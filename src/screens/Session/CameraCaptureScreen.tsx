import React, { useState } from 'react';
import { View, StyleSheet, Image, ScrollView, Alert, BackHandler } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { sessionService } from '../../services/sessionService';
import { agentService, AgentProfile } from '../../services/agentService';
import { supabase } from '../../services/supabaseClient';
import { SOSButton } from '../../components/SOSButton';

export const CameraCaptureScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  // @ts-ignore
  const { sessionId, sessionCode, step } = route.params || { sessionId: '', sessionCode: '', step: 'before_photo' };
  
  const resolvedStep = step as 'before_photo' | 'after_photo';
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);

  React.useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) agentService.getAgentProfile(user.id).then(setAgentProfile).catch(() => null);
    });
  }, []);

  React.useEffect(() => {
    const exitToToday = () => {
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] } as any);
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', exitToToday);

    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      if (e.data.action.type === 'GO_BACK') {
        e.preventDefault();
        exitToToday();
      }
    });

    return () => {
      backHandler.remove();
      unsubscribe();
    };
  }, [navigation]);

  const takePhoto = async () => {
    if (photos.length >= 4) return;
    
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      alert("تحتاج إلى السماح بالوصول إلى الكاميرا لالتقاط الصور.");
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.7, // Reduce size for faster upload
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setPhotos([...photos, result.assets[0].uri]);
    }
  };

  const handleSubmit = async () => {
    setUploading(true);
    try {
      await sessionService.registerSessionMedia(sessionId, resolvedStep, photos);
      // Navigate back with photo count so SessionDetailScreen updates its local counters
      navigation.navigate('SessionDetail' as any, { 
        sessionId, 
        photosAdded: photos.length, 
        completedStep: resolvedStep 
      });
    } catch (e: any) {
      Alert.alert('فشل الرفع', e.message || 'تعذر رفع الوسائط');
    } finally {
      setUploading(false);
    }
  };

  const isComplete = photos.length === 4;

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Typography variant="h2" align="center" style={styles.title}>
          {resolvedStep === 'before_photo' ? 'صور ما قبل الغسيل' : 'صور ما بعد الغسيل'}
        </Typography>
        <Typography variant="body" color="textLight" align="center" style={styles.subtitle}>
          التقط ٤ صور للمركبة ({photos.length}/4)
        </Typography>

        <View style={styles.photoGrid}>
          {[0, 1, 2, 3].map((index) => (
            <View key={index} style={styles.photoSlot}>
              {photos[index] ? (
                <Image source={{ uri: photos[index] }} style={styles.image} />
              ) : (
                <Typography variant="caption" color="textLight">فارغ</Typography>
              )}
            </View>
          ))}
        </View>

        {!isComplete ? (
          <Button 
            title="التقاط صورة" 
            onPress={takePhoto} 
            style={styles.actionBtn}
            disabled={uploading}
          />
        ) : (
          <Button 
            title={uploading ? "جاري الرفع إلى السحابة..." : "إرسال الصور"} 
            onPress={handleSubmit} 
            variant="primary"
            style={styles.actionBtn} 
            loading={uploading}
          />
        )}
      </ScrollView>
      <SOSButton
        sessionId={sessionId}
        sessionCode={sessionCode || sessionId}
        agentName={agentProfile?.fullName || 'وكيل'}
        agentCode={agentProfile?.agentCode || ''}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, alignItems: 'center' },
  title: { marginBottom: spacing.s },
  subtitle: { marginBottom: spacing.xl },
  photoGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', width: '100%', marginBottom: spacing.xl },
  photoSlot: { width: '48%', aspectRatio: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: borderRadii.m, marginBottom: spacing.m, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  actionBtn: { width: '100%' },
});
