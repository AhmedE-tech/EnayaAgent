import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { supabase } from '../services/supabaseClient';

/**
 * Watches the current agent's is_active flag via:
 *   1. Supabase Realtime subscription (push-based, instant)
 *   2. AppState listener (poll on foreground resume as a safety net)
 *
 * If is_active becomes false by either mechanism, the agent is
 * signed out immediately. The existing onAuthStateChange listener
 * in AuthContext will then redirect them to the login screen.
 */
export const useAgentStatusWatcher = (userId: string | null) => {
  const appState = useRef<AppStateStatus>(AppState.currentState);

  // -----------------------------------------------------------------
  // Helper: fetch is_active from DB and sign out if false
  // -----------------------------------------------------------------
  const checkAndSignOut = async (uid: string) => {
    try {
      const { data, error } = await supabase
        .from('agents')
        .select('is_active')
        .eq('id', uid)
        .single();

      if (error) {
        console.warn('[AgentWatcher] Failed to check is_active:', error.message);
        return;
      }

      if (data && data.is_active === false) {
        console.log('[AgentWatcher] Agent deactivated — signing out');
        await supabase.auth.signOut();
      }
    } catch (err) {
      console.warn('[AgentWatcher] Unexpected error:', err);
    }
  };

  useEffect(() => {
    if (!userId) return;

    // ---------------------------------------------------------------
    // 1. Realtime subscription on public.agents filtered to this user
    // ---------------------------------------------------------------
    const channel = supabase
      .channel(`agent-status-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'agents',
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const newRecord = payload.new as { is_active?: boolean };
          console.log('[AgentWatcher] Realtime UPDATE received:', newRecord);
          if (newRecord.is_active === false) {
            supabase.auth.signOut();
          }
        }
      )
      .subscribe();

    // ---------------------------------------------------------------
    // 2. AppState listener — check on every foreground resume
    // ---------------------------------------------------------------
    const handleAppStateChange = (nextState: AppStateStatus) => {
      const wasBackground =
        appState.current === 'background' || appState.current === 'inactive';
      const isNowActive = nextState === 'active';

      if (wasBackground && isNowActive) {
        console.log('[AgentWatcher] App foregrounded — checking is_active');
        checkAndSignOut(userId);
      }
      appState.current = nextState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    // Initial check when hook mounts (covers token-refresh re-hydration)
    checkAndSignOut(userId);

    return () => {
      supabase.removeChannel(channel);
      subscription.remove();
    };
  }, [userId]);
};
