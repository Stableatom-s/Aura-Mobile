import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Zap } from 'lucide-react-native';
import { BackHeader } from '@/components/common/BackHeader';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { apiService } from '@/services/apiService';
import { DEFAULT_PROFILE } from '@/services/storage';
import { CreditPack } from '@/types';

let RazorpayCheckout: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  RazorpayCheckout = require('react-native-razorpay').default;
} catch {
  RazorpayCheckout = null;
}

interface SubscriptionViewProps {
  onBack: () => void;
  isPremium?: boolean;
  credits?: number;
  userEmail?: string;
  userName?: string;
  onCreditsUpdated?: (newCredits: number) => void;
}

const DEFAULT_PACKS: CreditPack[] = [
  {
    id: 'starter_50',
    name: 'Starter Pack',
    credits: 50,
    amountInPaise: 9900,
    displayPrice: '₹99',
  },
  {
    id: 'plus_150',
    name: 'Plus Pack',
    credits: 150,
    amountInPaise: 24900,
    displayPrice: '₹249',
  },
  {
    id: 'pro_350',
    name: 'Pro Pack',
    credits: 350,
    amountInPaise: 49900,
    displayPrice: '₹499',
  },
];

const PERKS = [
  '1 credit = 1 thoughtful Gemini AI chat response',
  'Automatic credit refund if AI fails to respond',
  'Credits never expire — use them at your own pace',
  'Instant activation via UPI, Cards, or NetBanking',
];

export function SubscriptionView({
  onBack,
  credits = DEFAULT_PROFILE.credits ?? 0,
  userEmail = '',
  userName = '',
  onCreditsUpdated,
}: SubscriptionViewProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [packs, setPacks] = useState<CreditPack[]>(DEFAULT_PACKS);
  const [selectedPackId, setSelectedPackId] = useState<string>('plus_150');
  const [balance, setBalance] = useState<number>(credits);
  const [processing, setProcessing] = useState<boolean>(false);

  useEffect(() => {
    setBalance(credits);
  }, [credits]);

  useEffect(() => {
    let mounted = true;
    apiService
      .getCreditPacks()
      .then((res) => {
        if (!mounted) return;
        if (Array.isArray(res?.packs) && res.packs.length > 0) {
          setPacks(res.packs);
        }
        if (typeof res?.credits === 'number') {
          setBalance(res.credits);
          onCreditsUpdated?.(res.credits);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const selectedPack = packs.find((p) => p.id === selectedPackId) || packs[0];

  const handlePurchaseCredits = async () => {
    if (processing || !selectedPack) return;

    if (!RazorpayCheckout) {
      Alert.alert(
        t('Native Build Required') || 'Native Build Required',
        t('Razorpay checkout requires a native dev build.') ||
          'Razorpay checkout requires a native dev build.'
      );
      return;
    }

    try {
      setProcessing(true);
      const orderData = await apiService.createCreditOrder(selectedPack.id);

      const paymentResult = await RazorpayCheckout.open({
        description: `${selectedPack.name} (${selectedPack.credits} Aura Credits)`,
        currency: orderData.currency || 'INR',
        key: orderData.keyId,
        amount: String(orderData.amount),
        name: 'Aura',
        order_id: orderData.orderId,
        prefill: {
          email: userEmail || '',
          name: userName || '',
        },
        theme: { color: accentColor },
      });

      const verified = await apiService.verifyCreditPayment({
        razorpay_order_id: paymentResult.razorpay_order_id,
        razorpay_payment_id: paymentResult.razorpay_payment_id,
        razorpay_signature: paymentResult.razorpay_signature,
      });

      const updatedBalance =
        typeof verified?.credits === 'number'
          ? verified.credits
          : balance + selectedPack.credits;

      setBalance(updatedBalance);
      onCreditsUpdated?.(updatedBalance);

      Alert.alert(
        t('Credits Added!') || 'Credits Added!',
        `+${selectedPack.credits} ${t('credits added') || 'credits added'}. ${
          t('New balance') || 'New balance'
        }: ${updatedBalance}.`
      );
    } catch (err: any) {
      const description = err?.description || err?.message || '';
      const isCancelled =
        err?.code === 2 ||
        String(description).toLowerCase().includes('cancel');

      if (!isCancelled) {
        Alert.alert(
          t('Payment Incomplete') || 'Payment Incomplete',
          description ||
            t('Unable to complete payment. No amount was deducted.') ||
            'Unable to complete payment. No amount was deducted.'
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <BackHeader title={t('Aura Credits') || 'Aura Credits'} onBack={onBack} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.badgeHeader}>
          <View style={[styles.boltCircle, { backgroundColor: `${accentColor}22` }]}>
            <Zap size={26} color={accentColor} fill={accentColor} />
          </View>
          <Text style={[styles.balanceLabel, { fontSize: fonts.caption, color: colors.textMuted }]}>
            {t('AVAILABLE BALANCE') || 'AVAILABLE BALANCE'}
          </Text>
          <Text style={[styles.balanceValue, { color: colors.textPrimary }]}>
            {balance}{' '}
            <Text style={[styles.balanceUnit, { fontSize: fonts.subheading, color: colors.textSecondary }]}>
              {t('credits') || 'credits'}
            </Text>
          </Text>
          <Text style={[styles.subtext, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {t('Top up anytime — no recurring subscriptions.') ||
              'Top up anytime — no recurring subscriptions.'}
          </Text>
        </View>

        <View style={styles.packStack}>
          {packs.map((pack) => {
            const isSelected = pack.id === selectedPackId;
            const isPopular = pack.id === 'plus_150';
            const perCredit = (pack.amountInPaise / 100 / pack.credits).toFixed(2);

            return (
              <TouchableOpacity
                key={pack.id}
                activeOpacity={0.8}
                onPress={() => setSelectedPackId(pack.id)}
                style={[
                  styles.packCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: isSelected ? accentColor : colors.border,
                    borderWidth: isSelected ? 1.5 : 1,
                  },
                  isSelected && { backgroundColor: `${accentColor}12` },
                ]}
              >
                <View style={styles.packLeft}>
                  <View style={styles.packTitleRow}>
                    <Text style={[styles.packName, { color: colors.textPrimary, fontSize: fonts.body }]}>
                      {t(pack.name) || pack.name}
                    </Text>
                    {isPopular && (
                      <View style={[styles.badgePill, { backgroundColor: `${accentColor}26` }]}>
                        <Text style={[styles.badgeText, { color: accentColor }]}>
                          {t('POPULAR') || 'POPULAR'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.packCredits, { color: accentColor, fontSize: fonts.subheading }]}>
                    {pack.credits} {t('Credits') || 'Credits'}{' '}
                    <Text style={[styles.perCredit, { color: colors.textMuted, fontSize: fonts.caption }]}>
                      (₹{perCredit}/{t('msg') || 'msg'})
                    </Text>
                  </Text>
                </View>

                <Text style={[styles.packPrice, { color: colors.textPrimary, fontSize: fonts.subheading }]}>
                  {pack.displayPrice}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.perksCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.perksHeader, { fontSize: fonts.caption, color: colors.textMuted }]}>
            {t('HOW CREDITS WORK') || 'HOW CREDITS WORK'}
          </Text>
          {PERKS.map((p, idx) => (
            <View key={idx} style={styles.perkRow}>
              <View style={[styles.checkIcon, { backgroundColor: `${accentColor}20` }]}>
                <Check size={14} color={accentColor} />
              </View>
              <Text style={[styles.perkText, { fontSize: fonts.body, color: colors.textPrimary }]}>
                {t(p) || p}
              </Text>
            </View>
          ))}
        </View>

        {processing ? (
          <View style={styles.loadingBtn}>
            <ActivityIndicator size="small" color={accentColor} />
            <Text style={[styles.loadingText, { color: colors.textSecondary, fontSize: fonts.body }]}>
              {t('Opening Razorpay Checkout...') || 'Opening Razorpay Checkout...'}
            </Text>
          </View>
        ) : (
          <GradientButton
            title={`${t('Buy') || 'Buy'} ${selectedPack.credits} ${t('Credits for') || 'Credits for'} ${selectedPack.displayPrice}`}
            onPress={handlePurchaseCredits}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20 },
  badgeHeader: { alignItems: 'center', marginVertical: 18 },
  boltCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  balanceLabel: { fontWeight: '700', letterSpacing: 1.4 },
  balanceValue: { fontSize: 36, fontWeight: '900', marginTop: 2 },
  balanceUnit: { fontWeight: '600' },
  subtext: { marginTop: 4 },
  packStack: { gap: 12, marginBottom: 20 },
  packCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    padding: 16,
  },
  packLeft: { flex: 1 },
  packTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  packName: { fontWeight: '700' },
  badgePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  packCredits: { fontWeight: '800' },
  perCredit: { fontWeight: '500' },
  packPrice: { fontWeight: '900', marginLeft: 12 },
  perksCard: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    marginBottom: 24,
  },
  perksHeader: { fontWeight: '700', letterSpacing: 1.5, marginBottom: 16 },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  checkIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  perkText: { flex: 1, lineHeight: 18 },
  loadingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  loadingText: { fontWeight: '600' },
});