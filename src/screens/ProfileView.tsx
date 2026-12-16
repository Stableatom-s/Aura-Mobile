import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Moon,
  Globe,
  Bell,
  Shield,
  Download,
  Trash2,
  Zap,
  HelpCircle,
  Info,
  FileText,
  LogOut,
  ChevronRight,
  Check,
} from 'lucide-react-native';
import { ScreenState, UserProfileData } from '@/types';
import { DEFAULT_PROFILE, StorageService } from '@/services/storage';
import { apiService } from '@/services/apiService';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface ProfileViewProps {
  profile?: UserProfileData;
  onNavigate: (screen: ScreenState) => void;
  onSignOut?: () => void;
}

export function ProfileView({ profile, onNavigate, onSignOut }: ProfileViewProps) {
  const { colors, fonts, accentColor, theme } = useAppTheme();
  const { language, t } = useLanguage();
  const [journalCount, setJournalCount] = useState<number>(profile?.memories ?? 0);

  useEffect(() => {
    StorageService.getJournals()
      .then((list) => {
        setJournalCount(Math.max(profile?.memories ?? 0, list.length));
      })
      .catch(() => {});
  }, [profile?.memories]);

  const user = {
    name: profile?.name && profile.name !== 'User' ? profile.name : t('Aura Member') || 'Aura Member',
    email: profile?.email || '',
    avatarUrl: profile?.avatarUrl,
    streak: profile?.streak ?? DEFAULT_PROFILE.streak ?? 0,
    sessions: Math.max(profile?.sessions ?? 0, journalCount),
    memories: journalCount,
    credits: profile?.credits ?? DEFAULT_PROFILE.credits ?? 0,
  };

  const handleSignOut = () => {
    Alert.alert(
      t('Sign Out') || 'Sign Out',
      t('Are you sure you want to sign out?') || 'Are you sure you want to sign out?',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Sign Out') || 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await apiService.clearToken();
            await StorageService.clearAllData();
            await AsyncStorage.multiRemove([
              '@aura_chat_messages',
              '@aura_mood_logs',
              '@aura_notification_inbox',
            ]).catch(() => {});
            onSignOut?.();
            onNavigate('auth');
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerArea}>
        <View style={styles.avatarWrapper}>
          {user.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatarImage} />
          ) : (
            <LinearGradient
              colors={[accentColor, '#C084FC']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.avatarGradient}
            >
              <Text style={styles.avatarEmoji}>✨</Text>
            </LinearGradient>
          )}
          <View style={[styles.verifiedBadge, { borderColor: colors.background }]}>
            <Check size={11} color="#FFFFFF" strokeWidth={3} />
          </View>
        </View>

        <Text style={[styles.userName, { fontSize: fonts.title, color: colors.textPrimary }]}>
          {user.name}
        </Text>
        {Boolean(user.email) && (
          <Text style={[styles.userEmail, { fontSize: fonts.caption, color: colors.textMuted }]}>
            {user.email}
          </Text>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[styles.statNumber, { fontSize: fonts.title, color: accentColor }]}>
              {user.streak}
            </Text>
            <Text style={[styles.statLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
              {t('Streak') || 'Streak'}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statNumber, { fontSize: fonts.title, color: accentColor }]}>
              {user.sessions}
            </Text>
            <Text style={[styles.statLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
              {t('Sessions') || 'Sessions'}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statNumber, { fontSize: fonts.title, color: accentColor }]}>
              {user.memories}
            </Text>
            <Text style={[styles.statLabel, { fontSize: Math.max(10, fonts.caption - 1), color: colors.textMuted }]}>
              {t('Memories') || 'Memories'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onNavigate('subscription')}
          style={styles.upgradeBtnWrapper}
        >
          <LinearGradient
            colors={[accentColor, '#7C3AED']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.upgradeGradient}
          >
            <Zap size={15} color="#FFFFFF" fill="#FFFFFF" />
            <Text style={[styles.upgradeBtnText, { fontSize: fonts.body }]}>
              {t('Aura Credits') || 'Aura Credits'} · {user.credits}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <Text style={[styles.sectionTitle, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t('PREFERENCES') || 'PREFERENCES'}
      </Text>
      <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('appearance')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Moon size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Appearance') || 'Appearance'}
            </Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={[styles.menuValue, { fontSize: fonts.caption, color: colors.textMuted }]}>
              {theme.charAt(0).toUpperCase() + theme.slice(1)}
            </Text>
            <ChevronRight size={15} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('language')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Globe size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Language') || 'Language'}
            </Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={[styles.menuValue, { fontSize: fonts.caption, color: colors.textMuted }]}>
              {language.toUpperCase()}
            </Text>
            <ChevronRight size={15} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, styles.noBorder]}
          onPress={() => onNavigate('notifications')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Bell size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Notifications') || 'Notifications'}
            </Text>
          </View>
          <View style={styles.menuRight}>
            <ChevronRight size={15} color={colors.textMuted} />
          </View>
        </TouchableOpacity>
      </View>

      <Text style={[styles.sectionTitle, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t('PRIVACY') || 'PRIVACY'}
      </Text>
      <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('privacy')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Shield size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Privacy Settings') || 'Privacy Settings'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('export-memories')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Download size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Export Memories') || 'Export Memories'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, styles.noBorder]}
          onPress={() => onNavigate('delete-memories')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, styles.dangerIconSquare]}>
              <Trash2 size={16} color="#F87171" />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: '#F87171' }]}>
              {t('Delete Memories') || 'Delete Memories'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <Text style={[styles.sectionTitle, { fontSize: fonts.caption, color: colors.textMuted }]}>
        {t('ACCOUNT') || 'ACCOUNT'}
      </Text>
      <View style={[styles.cardGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('subscription')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Zap size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Aura Credits') || 'Aura Credits'}
            </Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={[styles.menuValue, { fontSize: fonts.caption, color: colors.textMuted }]}>
              {user.credits}
            </Text>
            <ChevronRight size={15} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('help')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <HelpCircle size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Help & Support') || 'Help & Support'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('about')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <Info size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('About Aura') || 'About Aura'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
          onPress={() => onNavigate('terms')}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, { backgroundColor: colors.background }]}>
              <FileText size={16} color={colors.textSecondary} />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Terms & Privacy Policy') || 'Terms & Privacy Policy'}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, styles.noBorder]}
          onPress={handleSignOut}
          activeOpacity={0.7}
        >
          <View style={styles.menuLeft}>
            <View style={[styles.iconSquare, styles.dangerIconSquare]}>
              <LogOut size={16} color="#F87171" />
            </View>
            <Text style={[styles.menuLabel, { fontSize: fonts.body, color: '#F87171' }]}>
              {t('Sign Out') || 'Sign Out'}
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 110,
  },
  headerArea: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarGradient: {
    width: 78,
    height: 78,
    borderRadius: 39,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  avatarEmoji: {
    fontSize: 34,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#10B981',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: {
    fontWeight: '800',
    marginBottom: 2,
  },
  userEmail: {
    marginBottom: 18,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 20,
    marginBottom: 18,
  },
  statBox: {
    alignItems: 'center',
  },
  statNumber: {
    fontWeight: '800',
    marginBottom: 2,
  },
  statLabel: {},
  upgradeBtnWrapper: {
    borderRadius: 22,
    overflow: 'hidden',
    elevation: 6,
    marginTop: 4,
  },
  upgradeGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    gap: 8,
  },
  upgradeBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sectionTitle: {
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 4,
  },
  cardGroup: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconSquare: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dangerIconSquare: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  menuLabel: {
    fontWeight: '500',
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuValue: {},
});