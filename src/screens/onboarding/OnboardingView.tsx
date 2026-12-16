import React, { useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Animated,
  Easing,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

const SLIDES = [
  {
    id: 'alone',
    title: "You're Never Alone",
    description:
      'Share your thoughts, feelings, worries, dreams, or victories — anytime, without judgment.',
    image: require('../../../assets/alone.png'),
  },
  {
    id: 'feelings',
    title: 'Understands Your Feelings',
    description:
      'Aura recognizes emotional context and responds with empathy, kindness, and understanding.',
    image: require('../../../assets/feelings.png'),
  },
  {
    id: 'matters',
    title: 'Remembers What Matters',
    description:
      'Important moments, goals, and conversations stay connected so every interaction feels meaningful.',
    image: require('../../../assets/matters.png'),
  },
  {
    id: 'anytime',
    title: 'Available Anytime',
    description:
      'Text, voice, or simply sit together in silence. Aura is always here for you.',
    image: require('../../../assets/anytime.png'),
  },
];

export function OnboardingView({ onComplete }: { onComplete: () => void }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const activeIdxRef = useRef(0);
  const slideAnim = useRef(new Animated.Value(0)).current;

  const { width } = useWindowDimensions();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  const imageSize = Math.min(width * 0.78, 300);

  const goToSlide = (targetIdx: number) => {
    activeIdxRef.current = targetIdx;
    setActiveIdx(targetIdx);

    slideAnim.stopAnimation();
    Animated.timing(slideAnim, {
      toValue: targetIdx,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const handleNext = () => {
    const current = activeIdxRef.current;
    if (current < SLIDES.length - 1) {
      goToSlide(current + 1);
    } else {
      slideAnim.stopAnimation();
      onComplete();
    }
  };

  const handleSkip = () => {
    slideAnim.stopAnimation();
    onComplete();
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeContainer, { backgroundColor: colors.background }]}
    >
      <View style={styles.headerBar}>
        {activeIdx < SLIDES.length - 1 ? (
          <TouchableOpacity
            onPress={handleSkip}
            activeOpacity={0.7}
            style={styles.skipBtn}
          >
            <Text style={[styles.skipText, { fontSize: fonts.caption, color: colors.textSecondary }]}>
              {t('Skip') || 'Skip'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ height: 20 }} />
        )}
      </View>

      <View style={styles.graphicContainer}>
        {SLIDES.map((slide, index) => {
          const opacity = slideAnim.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });

          const translateX = slideAnim.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [36, 0, -36],
            extrapolate: 'clamp',
          });

          const scale = slideAnim.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0.96, 1, 0.96],
            extrapolate: 'clamp',
          });

          return (
            <Animated.View
              key={slide.id}
              pointerEvents="none"
              style={[
                styles.stageLayer,
                {
                  opacity,
                  transform: [{ translateX }, { scale }],
                },
              ]}
            >
              <Image
                source={slide.image}
                style={{ width: imageSize, height: imageSize, borderRadius: 24 }}
                resizeMode="contain"
              />
            </Animated.View>
          );
        })}
      </View>

      <View style={styles.textAndActionContainer}>
        <View style={styles.textStage}>
          {SLIDES.map((slide, index) => {
            const opacity = slideAnim.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [0, 1, 0],
              extrapolate: 'clamp',
            });

            const translateX = slideAnim.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [28, 0, -28],
              extrapolate: 'clamp',
            });

            return (
              <Animated.View
                key={slide.id}
                pointerEvents="none"
                style={[
                  styles.textLayer,
                  {
                    opacity,
                    transform: [{ translateX }],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.slideTitle,
                    { fontSize: fonts.header, color: colors.textPrimary },
                  ]}
                >
                  {t(slide.title) || slide.title}
                </Text>
                <Text
                  style={[
                    styles.slideDesc,
                    { fontSize: fonts.body, color: colors.textSecondary },
                  ]}
                >
                  {t(slide.description) || slide.description}
                </Text>
              </Animated.View>
            );
          })}
        </View>

        <View style={styles.actionRow}>
          <View style={styles.dotsPillGroup}>
            {SLIDES.map((slide, i) => {
              const isActive = activeIdx === i;
              return (
                <View
                  key={slide.id}
                  style={[
                    styles.dotBase,
                    isActive
                      ? [styles.activeDot, { backgroundColor: accentColor }]
                      : [styles.inactiveDot, { backgroundColor: colors.border }],
                  ]}
                />
              );
            })}
          </View>

          <TouchableOpacity
            style={[
              styles.continueBtn,
              {
                backgroundColor: accentColor,
                shadowColor: accentColor,
              },
            ]}
            onPress={handleNext}
            activeOpacity={0.88}
          >
            <Text style={[styles.continueBtnText, { fontSize: fonts.body }]}>
              {activeIdx === SLIDES.length - 1
                ? t('Get Started') || 'Get Started'
                : t('Continue') || 'Continue'}
            </Text>
            <Text style={styles.arrowIcon}>→</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 26,
    paddingBottom: 28,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingTop: 10,
    height: 44,
  },
  skipBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  skipText: {
    fontWeight: '600',
  },
  graphicContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  stageLayer: {
    position: 'absolute',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textAndActionContainer: {
    paddingBottom: 16,
  },
  textStage: {
    height: 120,
    position: 'relative',
    marginBottom: 20,
  },
  textLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  slideTitle: {
    fontWeight: '900',
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  slideDesc: {
    lineHeight: 22,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dotsPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dotBase: {
    height: 5,
    borderRadius: 3,
  },
  activeDot: {
    width: 20,
  },
  inactiveDot: {
    width: 5,
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 18,
    gap: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  arrowIcon: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});