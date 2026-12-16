import { Alert, Box, Button, Chip, Stack, Tooltip } from "@mui/material";
import { type MouseEvent, useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { getSupabaseClient } from "../../utils/supabase";

/**
 * Shows the current user's email or a sign-in link in the page corner.
 *
 * @returns The account indicator.
 */
function AccountIndicator() {
  const [clientResult] = useState(() => {
    try {
      return { client: getSupabaseClient(), initializationError: "" };
    } catch (error) {
      return {
        client: null,
        initializationError:
          error instanceof Error
            ? error.message
            : "Unable to load account status.",
      };
    }
  });
  const [accountState, setAccountState] = useState(() => ({
    email: null as string | null,
    initializationError: clientResult.initializationError,
    isInitialized: clientResult.client === null,
  }));
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!clientResult.client) return;

    const { data } = clientResult.client.auth.onAuthStateChange(
      (event, session) => {
        setAccountState((currentState) => ({
          ...currentState,
          email: session?.user.email ?? null,
          isInitialized:
            currentState.isInitialized || event === "INITIAL_SESSION",
        }));
      },
    );

    return () => data.subscription.unsubscribe();
  }, [clientResult]);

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
      if (!clientResult.client) {
        throw new Error("Supabase is not configured.");
      }

      const { error } = await clientResult.client.auth.signOut({
        scope: "local",
      });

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

  if (!accountState.isInitialized) {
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
        {accountState.email ? (
          <Stack alignItems="center" direction="row" spacing={1}>
            <Chip
              aria-label={`Signed in as ${accountState.email}`}
              label={"Signed in as " + accountState.email}
              size="small"
              sx={{ maxWidth: { xs: 180, sm: 280 } }}
              title={accountState.email}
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
          <Tooltip title={accountState.initializationError}>
            <Button
              aria-label={
                accountState.initializationError
                  ? `Sign in. ${accountState.initializationError}`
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
