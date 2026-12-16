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
 * Displays the email-and-password sign-up page.
 *
 * @returns The sign-up page.
 */
function SignUp() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Creates an account with Supabase Auth.
   *
   * @param event - The form submission event.
   * @returns A promise that resolves when the sign-up attempt completes.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { data, error } = await getSupabaseClient().auth.signUp({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session) {
        // we enter this when email confirmation is not required.
        navigate("/", { replace: true });
        return;
      }

      setSuccessMessage(
        "Success! If you have not previously signed up with this email, you should receive a confirmation link.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your account.",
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
                Create your account
              </Typography>
              <Typography color="text.secondary">
                Sign up to start your learning journey.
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
                <TextField
                  autoComplete="new-password"
                  fullWidth
                  label="Password"
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
                <TextField
                  autoComplete="new-password"
                  fullWidth
                  label="Confirm password"
                  name="confirmPassword"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmPassword}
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
                      aria-label="Creating account"
                      color="inherit"
                      size={18}
                      sx={{ mr: 1 }}
                    />
                  )}
                  {isSubmitting ? "Creating account..." : "Create account"}
                </Button>

                <Typography
                  align="center"
                  color="text.secondary"
                  variant="body2"
                >
                  Already have an account?{" "}
                  <Link component={RouterLink} to="/login" underline="hover">
                    Sign in
                  </Link>
                  {" · "}
                  <Link
                    component={RouterLink}
                    to="/forgot-password"
                    underline="hover"
                  >
                    Forgot password?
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

export default SignUp;
