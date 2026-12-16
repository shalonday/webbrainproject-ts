import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

import { getSupabaseClient } from "../utils/supabase";

/**
 * Subscribes to the current Supabase auth session.
 *
 * @returns The client, current session state, and initialization status.
 */
export function useSupabaseSession() {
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
  const [sessionState, setSessionState] = useState(() => ({
    initializationError: clientResult.initializationError,
    isInitialized: clientResult.client === null,
    session: null as Session | null,
  }));

  useEffect(() => {
    if (!clientResult.client) return;

    const { data } = clientResult.client.auth.onAuthStateChange(
      (event, session) => {
        setSessionState((currentState) => ({
          initializationError: "",
          isInitialized:
            currentState.isInitialized || event === "INITIAL_SESSION",
          session,
        }));
      },
    );

    return () => data.subscription.unsubscribe();
  }, [clientResult]);

  return {
    client: clientResult.client,
    initializationError: sessionState.initializationError,
    isInitialized: sessionState.isInitialized,
    session: sessionState.session,
  };
}
