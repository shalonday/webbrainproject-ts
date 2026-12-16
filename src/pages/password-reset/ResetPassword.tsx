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
import { type FormEvent, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";

import { getSupabaseClient } from "../../utils/supabase";

/**
 * Displays the form for setting a new password from a reset link.
 *
 * @returns The password-reset page.
 */
function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Updates the password for the user authenticated by the reset link.
   *
   * @param event - The form submission event.
   * @returns A promise that resolves when the password update completes.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
                Enter your new password.
              </Typography>
            </Box>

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

                <Typography
                  align="center"
                  color="text.secondary"
                  variant="body2"
                >
                  Need another reset link?{" "}
                  <Link
                    component={RouterLink}
                    to="/forgot-password"
                    underline="hover"
                  >
                    Request one
                  </Link>
                </Typography>
              </Stack>
            </Box>
          </Stack>
        </Paper>
      </Box>
    </Container>
  );
}

export default ResetPassword;
