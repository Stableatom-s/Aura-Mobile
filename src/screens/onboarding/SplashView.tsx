import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View, Animated, Easing } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlowingOrb } from "@/components/common/GlowingOrb";
import { useAppTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";

export function SplashView({ onNext }: { onNext: () => void }) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const onNextRef = useRef(onNext);
  const insets = useSafeAreaInsets();
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();

  useEffect(() => {
    onNextRef.current = onNext;
  }, [onNext]);

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        onNextRef.current();
      });
    }, 1800);
    return () => clearTimeout(timer);
  }, [fadeAnim]);

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.background,
          opacity: fadeAnim,
          paddingTop: Math.max(insets.top + 20, 44),
          paddingBottom: Math.max(insets.bottom + 24, 44),
        },
      ]}
    >
      <View style={styles.center}>
        <GlowingOrb size={110} />
        <Text
          style={[
            styles.brandTitle,
            { color: colors.textPrimary },
          ]}
        >
          Aura
        </Text>
        <Text
          style={[
            styles.brandTagline,
            { fontSize: fonts.caption, color: accentColor },
          ]}
        >
          {t('ALWAYS HERE. ALWAYS LISTENING.') || 'ALWAYS HERE. ALWAYS LISTENING.'}
        </Text>
      </View>
      <Text
        style={[
          styles.footer,
          { fontSize: fonts.caption, color: colors.textMuted },
        ]}
      >
        {t('Your companion for every emotion.') || 'Your companion for every emotion.'}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  brandTitle: {
    fontSize: 50,
    fontWeight: "900",
    marginTop: 22,
    letterSpacing: -0.5,
  },
  brandTagline: {
    letterSpacing: 2.8,
    marginTop: 6,
    fontWeight: "600",
  },
  footer: {
    fontWeight: "500",
  },
});