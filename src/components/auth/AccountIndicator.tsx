import { Box, Button, Chip, Tooltip } from "@mui/material";
import { useEffect, useState } from "react";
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
      {accountState.email ? (
        <Chip
          aria-label={`Signed in as ${accountState.email}`}
          label={"Signed in as " + accountState.email}
          size="small"
          sx={{ maxWidth: { xs: 180, sm: 280 } }}
          title={accountState.email}
          variant="outlined"
        />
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
    </Box>
  );
}

export default AccountIndicator;
