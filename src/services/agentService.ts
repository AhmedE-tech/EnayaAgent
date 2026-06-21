import { supabase } from './supabaseClient';

export interface AgentProfile {
  id: string;
  role: string;
  fullName: string | null;
  phoneNumber: string | null;
  email: string | null;
  createdAt: string;
  isActive: boolean;
  agentCode: string | null;
}

export const agentService = {
  getAgentProfile: async (userId: string): Promise<AgentProfile> => {
    // 1. Fetch user data (locked fields)
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, role, full_name, phone_number, email, created_at')
      .eq('id', userId)
      .single();

    if (userError) {
      console.error('Error fetching user profile:', userError);
      throw new Error(`Failed to load user data: ${userError.message}`);
    }

    // 2. Fetch agent data (locked fields)
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('id, is_active, agent_code')
      .eq('id', userId)
      .maybeSingle();

    if (agentError) {
      console.error('Error fetching agent details:', agentError);
      throw new Error(`Failed to load agent data: ${agentError.message}`);
    }

    return {
      id: user.id,
      role: user.role,
      fullName: user.full_name,
      phoneNumber: user.phone_number,
      email: user.email,
      createdAt: user.created_at,
      isActive: agent ? agent.is_active : false,
      agentCode: agent ? agent.agent_code : null,
    };
  }
};
