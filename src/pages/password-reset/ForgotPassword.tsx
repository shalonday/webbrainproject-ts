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
import { Link as RouterLink } from "react-router-dom";

import { getSupabaseClient } from "../../utils/supabase";

/**
 * Displays the password-reset request page.
 *
 * @returns The password-reset request page.
 */
function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Sends a password-reset email through Supabase Auth.
   *
   * @param event - The form submission event.
   * @returns A promise that resolves when the reset request completes.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      const { error } = await getSupabaseClient().auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: `${window.location.origin}/reset-password` },
      );

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage(
        "If an account exists for this email, we’ll send password reset instructions.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to request a password reset.",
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
                Reset your password
              </Typography>
              <Typography color="text.secondary">
                Enter your email address and we’ll send password reset
                instructions if an account exists.
              </Typography>
            </Box>

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  autoComplete="email"
                  autoFocus
                  fullWidth
                  label="Email"
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />

                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
                {successMessage && (
                  <Alert severity="success">{successMessage}</Alert>
                )}

                <Button
                  disabled={isSubmitting}
                  fullWidth
                  type="submit"
                  variant="contained"
                >
                  {isSubmitting && (
                    <CircularProgress
                      aria-label="Sending reset link"
                      color="inherit"
                      size={18}
                      sx={{ mr: 1 }}
                    />
                  )}
                  {isSubmitting ? "Sending reset link..." : "Send reset link"}
                </Button>

                <Typography align="center" color="text.secondary" variant="body2">
                  Remembered your password?{" "}
                  <Link component={RouterLink} to="/login" underline="hover">
                    Sign in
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

export default ForgotPassword;
