import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabaseClient';

type LoginNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Auth'>;

export const LoginScreen = () => {
  const navigation = useNavigation<LoginNavigationProp>();
  const { signIn } = useAuth();

  const [agentId, setAgentId] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const ALLOWED_ROLES = ['agent', 'ceo', 'leader'];

  const handleLogin = async () => {
    if (!agentId || !password) {
      Alert.alert('خطأ', 'الرجاء إدخال معرف الوكيل وكلمة المرور.');
      return;
    }

    setIsLoading(true);
    try {
      // 1. Authenticate with Supabase
      await signIn(agentId, password);

      // 2. Fetch role + is_active in one parallel round-trip before
      //    the navigator can transition to Main.
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const [userResult, agentResult] = await Promise.all([
          supabase.from('users').select('role').eq('id', user.id).single(),
          supabase.from('agents').select('is_active').eq('id', user.id).maybeSingle(),
        ]);

        // --- Role gate ---
        const role = userResult.data?.role;
        if (userResult.error || !role || !ALLOWED_ROLES.includes(role)) {
          await supabase.auth.signOut();
          Alert.alert(
            'غير مصرح',
            'هذا التطبيق مخصص للوكلاء فقط. يرجى استخدام التطبيق الصحيح.'
          );
          return;
        }

        // --- is_active gate (agents only — ceo/operational_admin may not have an agents row) ---
        if (role === 'agent') {
          const agent = agentResult.data;
          if (agentResult.error || !agent || agent.is_active === false) {
            await supabase.auth.signOut();
            Alert.alert(
              'الحساب غير نشط',
              'حسابك غير نشط. يرجى التواصل مع المشرف.'
            );
            return;
          }
        }
      }
      // Auth state change in RootNavigator will automatically switch to Main
    } catch (error: any) {
      Alert.alert('فشل تسجيل الدخول', error.message || 'بيانات الاعتماد غير صالحة.');
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Typography variant="h1" color="primary" style={styles.title}>
            𝗘ＮＡ𝗬𝗔
          </Typography>
          <Typography variant="body" color="textLight" style={styles.subtitle}>
            بوابة عمليات الوكلاء
          </Typography>
        </View>

        <View style={styles.formContainer}>
          <Input
            label="معرف الوكيل"
            placeholder="أدخل معرف الوكيل الخاص بك"
            value={agentId}
            onChangeText={setAgentId}
            autoCapitalize="none"
            keyboardType="default"
            style={{ textAlign: 'right' }}
          />
          <Input
            label="كلمة المرور"
            placeholder="أدخل كلمة المرور"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={{ textAlign: 'right' }}
          />

          <Button
            title="تسجيل الدخول"
            onPress={handleLogin}
            loading={isLoading}
            style={styles.loginButton}
            size="large"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxxl,
  },
  title: {
    letterSpacing: 4,
    marginBottom: spacing.s,
  },
  subtitle: {
    letterSpacing: 1,
  },
  formContainer: {
    width: '100%',
  },
  loginButton: {
    marginTop: spacing.xl,
  },
});
