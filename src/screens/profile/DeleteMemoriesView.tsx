import React, { useState } from 'react';
import { StyleSheet, Text, View, Alert, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Trash2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackHeader } from '@/components/common/BackHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { StorageService } from '@/services/storage';
import { apiService } from '@/services/apiService';

export function DeleteMemoriesView({ onBack }: { onBack: () => void }) {
  const { colors, fonts } = useAppTheme();
  const { t } = useLanguage();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = () => {
    if (deleting) return;
    Alert.alert(
      t('Permanent Action') || 'Permanent Action',
      t(
        'This will erase all your logged journals, emotional trends, and AI session history. This cannot be undone.'
      ) ||
        'This will erase all your logged journals, emotional trends, and AI session history. This cannot be undone.',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Delete Everything') || 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);

              // 1. Delete cloud journal entries if authenticated
              try {
                const res = await apiService.getJournalEntries();
                const remoteEntries = res?.entries || res?.journals || res?.data || [];
                if (Array.isArray(remoteEntries) && remoteEntries.length > 0) {
                  await Promise.allSettled(
                    remoteEntries
                      .filter((entry: any) => entry?._id)
                      .map((entry: any) => apiService.deleteJournalEntry(String(entry._id)))
                  );
                }
              } catch {
                // Proceed with local wipe if offline
              }

              // 2. Clear local journals, chat history, mood logs, and selected emotion
              await StorageService.clearAllMemories();
              await StorageService.saveSelectedEmotion(null);

              const allKeys = await AsyncStorage.getAllKeys();
              const memoryKeys = allKeys.filter(
                (k) =>
                  k === '@aura_chat_messages' ||
                  k === '@aura_mood_logs' ||
                  k === '@aura_notification_inbox' ||
                  k.includes('journal') ||
                  k.includes('chat')
              );
              if (memoryKeys.length > 0) {
                await AsyncStorage.multiRemove(memoryKeys);
              }

              // 3. Reset cached counters on stored profile
              const profile = await StorageService.getProfile();
              await StorageService.saveProfile({
                ...profile,
                memories: 0,
                sessions: 0,
              });

              Alert.alert(
                t('Data Cleared') || 'Data Cleared',
                t('Your memories have been erased.') || 'Your memories have been erased.'
              );
              onBack();
            } catch {
              Alert.alert(
                t('Error') || 'Error',
                t('Could not clear all stored data.') || 'Could not clear all stored data.'
              );
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <BackHeader title={t('Delete Memories') || 'Delete Memories'} onBack={onBack} />

      <View style={styles.centerArea}>
        <View style={styles.trashCircle}>
          <Trash2 size={36} color="#EF4444" />
        </View>
        <Text style={[styles.title, { fontSize: fonts.title, color: colors.textPrimary }]}>
          {t('Clear All Personal Data') || 'Clear All Personal Data'}
        </Text>
        <Text style={[styles.description, { fontSize: fonts.body, color: colors.textSecondary }]}>
          {t(
            'You have full ownership of your data. Tapping below permanently purges your journal entries, chat logs, and emotional stats from your account and this device.'
          ) ||
            'You have full ownership of your data. Tapping below permanently purges your journal entries, chat logs, and emotional stats from your account and this device.'}
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.deleteBtn, deleting && { opacity: 0.6 }]}
        onPress={handleDelete}
        disabled={deleting}
        activeOpacity={0.85}
      >
        {deleting ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Text style={[styles.deleteText, { fontSize: fonts.body }]}>
            {t('Delete All Data') || 'Delete All Data'}
          </Text>
        )}
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    paddingBottom: 28,
  },
  centerArea: {
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  trashCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    lineHeight: 20,
  },
  deleteBtn: {
    backgroundColor: '#EF4444',
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
  },
  deleteText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});