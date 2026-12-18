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
 * Displays the email-and-password sign-in page.
 *
 * @returns The login page.
 */
function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Submits the entered credentials to Supabase Auth.
   *
   * @param event - The form submission event.
   * @returns A promise that resolves when the sign-in attempt completes.
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const { error } = await getSupabaseClient().auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to sign in.",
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
                Sign in to the
                <br />
                Web Brain Project
              </Typography>
              <Typography color="text.secondary">
                Use your account to continue.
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
                  autoComplete="current-password"
                  fullWidth
                  label="Password"
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />

                <Link
                  component={RouterLink}
                  sx={{ alignSelf: "flex-end" }}
                  to="/forgot-password"
                  underline="hover"
                  variant="body2"
                >
                  Forgot password?
                </Link>

                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

                <Button
                  disabled={isSubmitting}
                  fullWidth
                  type="submit"
                  variant="contained"
                >
                  {isSubmitting && (
                    <CircularProgress
                      aria-label="Signing in"
                      color="inherit"
                      size={18}
                      sx={{ mr: 1 }}
                    />
                  )}
                  {isSubmitting ? "Signing in..." : "Sign in"}
                </Button>

                <Button component={RouterLink} to="/" variant="text">
                  Back to search
                </Button>

                <Typography align="center" color="text.secondary" variant="body2">
                  Don&apos;t have an account?{" "}
                  <Link component={RouterLink} to="/signup" underline="hover">
                    Sign up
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

export default Login;
