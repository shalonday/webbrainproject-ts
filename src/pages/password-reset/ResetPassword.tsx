import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";

import { getSupabaseClient } from "../../utils/supabase";

/**
 * Displays the form for setting a new password from a reset link.
 *
 * @returns The password-reset page.
 */
function ResetPassword() {
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const [recoveryStatus, setRecoveryStatus] = useState<
    "checking" | "ready" | "invalid"
  >("checking");
  const [recoveryError, setRecoveryError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(hash.replace(/^#/, ""));
    const query = new URLSearchParams(search);
    const hasCallbackError = [fragment, query].some(
      (params) =>
        params.has("error") ||
        params.has("error_code") ||
        params.has("error_description"),
    );

    if (hasCallbackError) {
      setRecoveryStatus("invalid");
      setRecoveryError("This reset link is invalid or has expired.");
      return;
    }

    setRecoveryStatus("checking");
    setRecoveryError("");
    const hasRecoveryCallback =
      fragment.has("access_token") && fragment.get("type") === "recovery";
    let active = true;

    try {
      const { auth } = getSupabaseClient();
      const { data: { subscription } } = auth.onAuthStateChange(
        (event, session) => {
          if (!active) return;
          if (event === "PASSWORD_RECOVERY" && session) {
            setRecoveryStatus("ready");
          } else if (event === "SIGNED_OUT") {
            setRecoveryStatus("invalid");
            setRecoveryError("Your recovery session has ended.");
          } else if (event === "INITIAL_SESSION" && !hasRecoveryCallback) {
            setRecoveryStatus("invalid");
            setRecoveryError("Open a valid password reset link to continue.");
          }
        },
      );

      void auth
        .initialize()
        .then(({ error }) => {
          if (active && error) {
            setRecoveryStatus("invalid");
            setRecoveryError(error.message);
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setRecoveryStatus("invalid");
            setRecoveryError(
              error instanceof Error
                ? error.message
                : "Unable to verify reset link.",
            );
          }
        });

      return () => {
        active = false;
        subscription.unsubscribe();
      };
    } catch (error) {
      setRecoveryStatus("invalid");
      setRecoveryError(
        error instanceof Error ? error.message : "Unable to verify reset link.",
      );
    }
  }, [hash, search]);

  /**
   * Updates the password for the user authenticated by the reset link.
   *
   * @param event - The form submission event.
   * @returns A promise that resolves when the password update completes.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recoveryStatus !== "ready") return;
    setErrorMessage("");

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await getSupabaseClient().auth.updateUser({ password });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to update your password.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          alignItems: "center",
          display: "flex",
          justifyContent: "center",
          minHeight: "100vh",
          py: 4,
        }}
      >
        <Paper
          component="main"
          elevation={3}
          sx={{ maxWidth: 440, p: { xs: 3, sm: 4 }, width: "100%" }}
        >
          <Stack spacing={3}>
            <Box>
              <Typography component="h1" gutterBottom variant="h4">
                Choose a new password
              </Typography>
              <Typography color="text.secondary">
                {recoveryStatus === "ready"
                  ? "Enter your new password."
                  : "Open a valid password reset link to continue."}
              </Typography>
            </Box>

            {recoveryStatus === "checking" && (
              <Typography role="status">Checking your reset link...</Typography>
            )}
            {recoveryStatus === "invalid" && (
              <Alert severity="error">{recoveryError}</Alert>
            )}

            {recoveryStatus === "ready" && (
              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <TextField
                    autoComplete="new-password"
                    autoFocus
                    fullWidth
                    label="New password"
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type="password"
                    value={password}
                  />
                  <TextField
                    autoComplete="new-password"
                    fullWidth
                    label="Confirm new password"
                    name="confirmPassword"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    type="password"
                    value={confirmPassword}
                  />

                  {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

                  <Button
                    disabled={isSubmitting}
                    fullWidth
                    type="submit"
                    variant="contained"
                  >
                    {isSubmitting && (
                      <CircularProgress
                        aria-label="Updating password"
                        color="inherit"
                        size={18}
                        sx={{ mr: 1 }}
                      />
                    )}
                    {isSubmitting ? "Updating password..." : "Update password"}
                  </Button>
                </Stack>
              </Box>
            )}
            <Typography align="center" color="text.secondary" variant="body2">
              Need another reset link?{" "}
              <Link component={RouterLink} to="/forgot-password" underline="hover">
                Request one
              </Link>
            </Typography>
          </Stack>
        </Paper>
      </Box>
    </Container>
  );
}

export default ResetPassword;
