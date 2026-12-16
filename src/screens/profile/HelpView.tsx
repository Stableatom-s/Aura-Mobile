import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Linking,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronDown, ChevronUp, MessageSquare, Mail } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: 'How does Aura understand my emotions?',
    a: 'Aura uses emotional intelligence prompts trained to understand tone, word choice, and contextual cues from your check-ins and reflections, offering compassionate and relevant guidance.',
  },
  {
    q: 'Is my data private and secure?',
    a: 'Your journal entries and profile preferences are encrypted in transit and stored securely in your personal account. You can export or permanently delete your memories at any time.',
  },
  {
    q: 'Can I use Aura offline?',
    a: 'Yes. Daily journaling, breathing exercises, mood check-ins, and viewing cached records function offline without an active internet connection.',
  },
  {
    q: 'How do I delete my memories?',
    a: 'Go to Profile → Privacy → Delete Memories to permanently erase all conversation transcripts, mood logs, and journal entries.',
  },
  {
    q: 'How do Aura Credits work?',
    a: 'Aura Credits power AI chat and voice assistant responses on demand with no recurring subscription required.',
  },
];

export function HelpView({ onBack }: { onBack: () => void }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const toggleAccordion = (idx: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenIdx((prev) => (prev === idx ? null : idx));
  };

  const handleEmail = () => {
    Linking.openURL('mailto:support@aura.ai').catch(() => {});
  };

  const handleWebsiteHelp = () => {
    Linking.openURL('https://aura-mobile-pi.vercel.app').catch(() => {});
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeContainer, { backgroundColor: colors.background }]}
    >
      <View style={styles.navBar}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={onBack}
          activeOpacity={0.7}
        >
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.navTitle, { fontSize: fonts.title, color: colors.textPrimary }]}>
          {t('Help & Support') || 'Help & Support'}
        </Text>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cardsRow}>
          <TouchableOpacity
            style={[styles.topCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={handleWebsiteHelp}
            activeOpacity={0.75}
          >
            <View style={[styles.iconCircle, { backgroundColor: `${accentColor}1A` }]}>
              <MessageSquare size={17} color={accentColor} />
            </View>
            <Text style={[styles.cardTitle, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Support Center') || 'Support Center'}
            </Text>
            <Text style={[styles.cardSub, { fontSize: fonts.caption, color: colors.textMuted }]}>
              aura-mobile-pi.vercel.app
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.topCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={handleEmail}
            activeOpacity={0.75}
          >
            <View style={[styles.iconCircle, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
              <Mail size={17} color="#10B981" />
            </View>
            <Text style={[styles.cardTitle, { fontSize: fonts.body, color: colors.textPrimary }]}>
              {t('Email Us') || 'Email Us'}
            </Text>
            <Text style={[styles.cardSub, { fontSize: fonts.caption, color: colors.textMuted }]}>
              support@aura.ai
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
          {t('FREQUENTLY ASKED') || 'FREQUENTLY ASKED'}
        </Text>

        <View style={styles.faqStack}>
          {FAQS.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <View
                key={idx}
                style={[
                  styles.faqCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  isOpen && {
                    borderColor: accentColor,
                    backgroundColor: `${accentColor}0D`,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.faqHeaderRow}
                  onPress={() => toggleAccordion(idx)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.faqQuestionText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                    {t(faq.q) || faq.q}
                  </Text>
                  {isOpen ? (
                    <ChevronUp size={16} color={accentColor} />
                  ) : (
                    <ChevronDown size={16} color={colors.textMuted} />
                  )}
                </TouchableOpacity>

                {isOpen && (
                  <View style={[styles.answerContainer, { borderTopColor: colors.border }]}>
                    <Text style={[styles.faqAnswerText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
                      {t(faq.a) || faq.a}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 16,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navTitle: {
    fontWeight: '800',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  topCard: {
    flex: 1,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontWeight: '700',
    marginBottom: 3,
  },
  cardSub: {
    fontWeight: '500',
  },
  sectionHeader: {
    letterSpacing: 1.5,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 12,
    marginLeft: 4,
  },
  faqStack: {
    gap: 10,
  },
  faqCard: {
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  faqHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  faqQuestionText: {
    fontWeight: '600',
    flex: 1,
    paddingRight: 12,
  },
  answerContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  faqAnswerText: {
    lineHeight: 20,
  },
});