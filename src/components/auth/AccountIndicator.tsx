import { Alert, Box, Button, Chip, Stack, Tooltip } from "@mui/material";
import { type MouseEvent, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { useSupabaseSession } from "../../hooks/useSupabaseSession";

/**
 * Shows the current user's email or a sign-in link in the page corner.
 *
 * @returns The account indicator.
 */
function AccountIndicator() {
  const { client, initializationError, isInitialized, session } =
    useSupabaseSession();
  const email = session?.user.email ?? null;
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  /**
   * Signs out of this browser session.
   *
   * @param event - The button click event.
   * @returns A promise that resolves when sign-out completes.
   */
  async function handleSignOut(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    setSignOutError("");
    setIsSigningOut(true);

    try {
      if (!client) {
        throw new Error("Supabase is not configured.");
      }

      const { error } = await client.auth.signOut({ scope: "local" });

      if (error) {
        setSignOutError(error.message);
      }
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : "Unable to sign out.",
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  if (!isInitialized) {
    return null;
  }

  return (
    <Box
      sx={{
        position: "fixed",
        right: 92,
        top: 32,
        zIndex: 1100,
      }}
    >
      <Stack alignItems="flex-end" spacing={1}>
        {email ? (
          <Stack alignItems="center" direction="row" spacing={1}>
            <Chip
              aria-label={`Signed in as ${email}`}
              label={"Signed in as " + email}
              size="small"
              sx={{ maxWidth: { xs: 180, sm: 280 } }}
              title={email}
              variant="outlined"
            />
            <Button
              disabled={isSigningOut}
              onClick={handleSignOut}
              size="small"
              variant="outlined"
            >
              {isSigningOut ? "Signing out..." : "Sign out"}
            </Button>
          </Stack>
        ) : (
          <Tooltip title={initializationError}>
            <Button
              aria-label={
                initializationError
                  ? `Sign in. ${initializationError}`
                  : "Sign in"
              }
              component={RouterLink}
              to="/login"
              variant="outlined"
            >
              Sign in
            </Button>
          </Tooltip>
        )}
        {signOutError && <Alert severity="error">{signOutError}</Alert>}
      </Stack>
    </Box>
  );
}

export default AccountIndicator;
