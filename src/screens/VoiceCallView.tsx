import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react-native';
import * as Speech from 'expo-speech';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { GlowingOrb } from '@/components/common/GlowingOrb';
import { ScreenState } from '@/types';
import { useAppTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { apiService } from '@/services/apiService';

interface VoiceCallViewProps {
  onBack: () => void;
  onNavigate: (screen: ScreenState) => void;
  detectedMood?: string;
  onCreditsChange?: (credits: number) => void;
}

type AssistantState = 'initializing' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';

export function VoiceCallView({
  onBack,
  onNavigate,
  detectedMood = 'Calm',
  onCreditsChange,
}: VoiceCallViewProps) {
  const { colors, fonts, accentColor } = useAppTheme();
  const { t } = useLanguage();
  const [assistantState, setAssistantState] = useState<AssistantState>('initializing');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [assistantReply, setAssistantReply] = useState(
    "Hi, I'm listening. Tell me what's on your mind."
  );

  const isMountedRef = useRef(true);
  const isMutedRef = useRef(false);
  const isSpeakerOnRef = useRef(true);
  const stateRef = useRef<AssistantState>('initializing');
  const latestTranscriptRef = useRef('');
  const hasSubmittedTurnRef = useRef(false);
  const historyRef = useRef<Array<{ sender: 'user' | 'ai'; text: string }>>([]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isSpeakerOnRef.current = isSpeakerOn;
  }, [isSpeakerOn]);

  const setStatus = useCallback((next: AssistantState) => {
    stateRef.current = next;
    if (isMountedRef.current) {
      setAssistantState(next);
    }
  }, []);

  const waveHeights = useRef(
    [10, 18, 14, 28, 20, 36, 16, 26, 40, 22, 34, 18, 28, 14, 22, 12].map(
      (val) => new Animated.Value(val)
    )
  ).current;

  const animateBarsWithLevel = useCallback(
    (level: number) => {
      const normalized = Math.max(0.15, Math.min(1, (level + 2) / 12));
      waveHeights.forEach((bar, idx) => {
        const spread = Math.sin((idx / waveHeights.length) * Math.PI);
        const target = 8 + normalized * 34 * (0.45 + 0.55 * spread);
        Animated.timing(bar, {
          toValue: target,
          duration: 120,
          useNativeDriver: false,
        }).start();
      });
    },
    [waveHeights]
  );

  useEffect(() => {
    if (assistantState === 'muted' || assistantState === 'error') {
      waveHeights.forEach((anim) =>
        Animated.timing(anim, {
          toValue: 8,
          duration: 200,
          useNativeDriver: false,
        }).start()
      );
      return;
    }

    const waveAnimations = waveHeights.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue:
              assistantState === 'speaking'
                ? 14 + Math.random() * 28
                : assistantState === 'thinking'
                  ? 12 + Math.random() * 14
                  : 8 + Math.random() * 22,
            duration: 320 + (i % 5) * 70,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(anim, {
            toValue: 6 + Math.random() * 12,
            duration: 320 + (i % 5) * 70,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      )
    );

    waveAnimations.forEach((anim) => anim.start());
    return () => {
      waveAnimations.forEach((anim) => anim.stop());
    };
  }, [assistantState, waveHeights]);

  const startListening = useCallback(async () => {
    if (!isMountedRef.current) return;
    if (isMutedRef.current) {
      setStatus('muted');
      return;
    }

    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setStatus('error');
        setAssistantReply('Microphone permission is required for voice assistant mode.');
        return;
      }

      latestTranscriptRef.current = '';
      hasSubmittedTurnRef.current = false;
      setLiveTranscript('');
      setStatus('listening');

      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
      });
    } catch {
      setStatus('error');
      setAssistantReply('Speech recognition is unavailable on this device.');
    }
  }, [setStatus]);

  const askAuraAndSpeak = useCallback(
    async (spokenText: string) => {
      const cleanInput = spokenText.trim();
      if (!cleanInput || !isMountedRef.current) {
        startListening();
        return;
      }

      setStatus('thinking');
      setLiveTranscript(`"${cleanInput}"`);
      setAssistantReply('');

      const moodLabel = detectedMood.replace(/\s*detected$/i, '').trim() || 'Calm';
      let fullResponse = '';

      try {
        await apiService.streamChatMessage(
          {
            message: cleanInput,
            moodContext: moodLabel,
            conversationHistory: historyRef.current.slice(-8),
          },
          (chunk) => {
            if (!isMountedRef.current) return;
            fullResponse += chunk;
            setAssistantReply(fullResponse);
          },
          (creditsRemaining) => {
            onCreditsChange?.(creditsRemaining);
          }
        );

        const finalReply =
          fullResponse.trim() || "I'm here with you. Could you share a little more?";
        setAssistantReply(finalReply);
        apiService.logActivity('voice', 'Voice assistant turn completed');

        historyRef.current = [
          ...historyRef.current,
          { sender: 'user', text: cleanInput },
          { sender: 'ai', text: finalReply },
        ];

        if (!isMountedRef.current) return;

        if (isSpeakerOnRef.current) {
          setStatus('speaking');
          Speech.stop();
          Speech.speak(finalReply, {
            language: 'en-US',
            rate: 0.98,
            pitch: 1.0,
            onDone: () => {
              if (isMountedRef.current && stateRef.current === 'speaking') {
                startListening();
              }
            },
            onStopped: () => {},
            onError: () => {
              if (isMountedRef.current) {
                startListening();
              }
            },
          });
        } else {
          setTimeout(() => {
            if (isMountedRef.current && stateRef.current === 'thinking') {
              startListening();
            }
          }, 2200);
        }
      } catch (err: any) {
        if (!isMountedRef.current) return;
        if (err?.code === 'INSUFFICIENT_CREDITS' || err?.status === 402) {
          onCreditsChange?.(0);
          setStatus('muted');
          setAssistantReply(
            'You have used all your Aura credits. Top up credits in Aura Credits to continue.'
          );
          return;
        }
        const msg = err?.message || 'Unable to reach Aura right now.';
        setAssistantReply(msg);
        setTimeout(() => {
          if (isMountedRef.current && stateRef.current !== 'muted') {
            startListening();
          }
        }, 2500);
      }
    },
    [detectedMood, onCreditsChange, setStatus, startListening]
  );

  useSpeechRecognitionEvent('start', () => {
    if (isMountedRef.current && !isMutedRef.current) {
      setStatus('listening');
    }
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript || '';
    if (!transcript) return;
    latestTranscriptRef.current = transcript;
    setLiveTranscript(transcript);

    if (event.isFinal && !hasSubmittedTurnRef.current) {
      hasSubmittedTurnRef.current = true;
      askAuraAndSpeak(transcript);
    }
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    if (stateRef.current === 'listening' && typeof event.value === 'number') {
      animateBarsWithLevel(event.value);
    }
  });

  useSpeechRecognitionEvent('end', () => {
    if (!isMountedRef.current) return;

    if (stateRef.current === 'listening' && !hasSubmittedTurnRef.current) {
      const pending = latestTranscriptRef.current.trim();
      if (pending) {
        hasSubmittedTurnRef.current = true;
        askAuraAndSpeak(pending);
      } else if (!isMutedRef.current) {
        setTimeout(() => {
          if (isMountedRef.current && stateRef.current === 'listening' && !isMutedRef.current) {
            startListening();
          }
        }, 250);
      }
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!isMountedRef.current) return;
    if (event.error === 'not-allowed') {
      setStatus('error');
      setAssistantReply('Microphone permission denied. Please enable it in device Settings.');
      return;
    }

    if (stateRef.current === 'listening' && !isMutedRef.current && !hasSubmittedTurnRef.current) {
      setTimeout(() => {
        if (isMountedRef.current && stateRef.current === 'listening' && !isMutedRef.current) {
          startListening();
        }
      }, 400);
    }
  });

  useEffect(() => {
    isMountedRef.current = true;
    startListening();

    return () => {
      isMountedRef.current = false;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Ignore if already stopped
      }
      Speech.stop();
    };
  }, [startListening]);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      isMutedRef.current = nextMuted;
      if (nextMuted) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // Ignore
        }
        setStatus('muted');
      } else {
        Speech.stop();
        startListening();
      }
      return nextMuted;
    });
  };

  const handleToggleSpeaker = () => {
    setIsSpeakerOn((prev) => {
      const nextSpeaker = !prev;
      isSpeakerOnRef.current = nextSpeaker;
      if (!nextSpeaker) {
        Speech.stop();
        if (stateRef.current === 'speaking') {
          startListening();
        }
      }
      return nextSpeaker;
    });
  };

  const handleOrbInterrupt = () => {
    if (isMutedRef.current) return;
    if (stateRef.current === 'speaking') {
      Speech.stop();
      startListening();
    } else if (stateRef.current === 'error') {
      startListening();
    }
  };

  const handleEndCall = () => {
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // Ignore
    }
    Speech.stop();
    onBack();
  };

  const statusConfig: Record<AssistantState, { emoji: string; label: string }> = {
    initializing: { emoji: '🎙️', label: t('Starting mic...') || 'Starting mic...' },
    listening: { emoji: '🎙️', label: t('Listening...') || 'Listening...' },
    thinking: { emoji: '✨', label: t('Aura is thinking...') || 'Aura is thinking...' },
    speaking: {
      emoji: '🔊',
      label: t('Aura is speaking (tap orb to interrupt)') || 'Aura is speaking (tap orb to interrupt)',
    },
    muted: { emoji: '🔇', label: t('Microphone muted') || 'Microphone muted' },
    error: { emoji: '⚠️', label: t('Tap orb to retry') || 'Tap orb to retry' },
  };

  const currentBadge = statusConfig[assistantState];

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeContainer, { backgroundColor: colors.background }]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.listeningBadge,
            { backgroundColor: `${accentColor}1F`, borderColor: `${accentColor}4D` },
          ]}
        >
          <Text style={styles.micEmoji}>{currentBadge.emoji}</Text>
          <Text style={[styles.listeningText, { fontSize: fonts.caption, color: accentColor }]}>
            {currentBadge.label}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.closeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={handleEndCall}
          activeOpacity={0.7}
        >
          <X size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.moodBadgeContainer}>
        <View style={styles.moodPill}>
          <Text style={styles.moodEmoji}>😌</Text>
          <Text style={[styles.moodPillText, { fontSize: fonts.caption }]}>{detectedMood}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.orbCenter}
        onPress={handleOrbInterrupt}
        activeOpacity={0.85}
      >
        <GlowingOrb size={88} />
      </TouchableOpacity>

      <View style={styles.waveformRow}>
        {waveHeights.map((animHeight, index) => (
          <Animated.View
            key={index}
            style={[
              styles.waveBar,
              {
                height: animHeight,
                backgroundColor: accentColor,
              },
            ]}
          />
        ))}
      </View>

      <View style={styles.transcriptBox}>
        {Boolean(liveTranscript) && (
          <Text
            style={[styles.userTranscriptText, { fontSize: fonts.caption, color: accentColor }]}
            numberOfLines={2}
          >
            {liveTranscript}
          </Text>
        )}
        <Text
          style={[styles.whisperText, { fontSize: fonts.body, color: colors.textSecondary }]}
          numberOfLines={4}
        >
          {assistantReply || (t('Thinking...') || 'Thinking...')}
        </Text>
      </View>

      <View style={styles.callControlsRow}>
        <TouchableOpacity
          style={styles.controlItem}
          onPress={handleToggleMute}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.controlCircle,
              { backgroundColor: colors.surface, borderColor: colors.border },
              isMuted && styles.controlCircleActive,
            ]}
          >
            <MicOff size={22} color={isMuted ? '#EF4444' : colors.textPrimary} />
          </View>
          <Text style={[styles.controlLabel, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {isMuted ? t('Unmute') || 'Unmute' : t('Mute') || 'Mute'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.controlItem}
          onPress={handleEndCall}
          activeOpacity={0.75}
        >
          <View style={styles.endCallCircle}>
            <PhoneOff size={24} color="#FFFFFF" />
          </View>
          <Text style={[styles.controlLabel, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {t('End') || 'End'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.controlItem}
          onPress={handleToggleSpeaker}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.controlCircle,
              { backgroundColor: colors.surface, borderColor: colors.border },
              !isSpeakerOn && styles.controlCircleInactive,
            ]}
          >
            {isSpeakerOn ? (
              <Volume2 size={22} color={colors.textPrimary} />
            ) : (
              <VolumeX size={22} color={colors.textMuted} />
            )}
          </View>
          <Text style={[styles.controlLabel, { fontSize: fonts.caption, color: colors.textSecondary }]}>
            {isSpeakerOn ? t('Speaker') || 'Speaker' : t('Muted Audio') || 'Muted Audio'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.textModeContainer}>
        <TouchableOpacity
          style={[styles.textModeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => {
            try {
              ExpoSpeechRecognitionModule.abort();
            } catch {
              // Ignore
            }
            Speech.stop();
            onNavigate('chat');
          }}
          activeOpacity={0.75}
        >
          <Text style={[styles.textModeBtnText, { fontSize: fonts.caption, color: colors.textPrimary }]}>
            {t('Switch to Text Mode') || 'Switch to Text Mode'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  listeningBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  micEmoji: {
    fontSize: 13,
  },
  listeningText: {
    fontWeight: '700',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  moodBadgeContainer: {
    alignItems: 'center',
    marginTop: 10,
  },
  moodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  moodEmoji: {
    fontSize: 14,
  },
  moodPillText: {
    color: '#34D399',
    fontWeight: '600',
  },
  orbCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  waveformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    gap: 4.5,
    paddingHorizontal: 30,
  },
  waveBar: {
    width: 3.5,
    borderRadius: 2,
    opacity: 0.85,
  },
  transcriptBox: {
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 6,
    minHeight: 74,
    justifyContent: 'center',
  },
  userTranscriptText: {
    textAlign: 'center',
    fontWeight: '600',
    fontStyle: 'italic',
  },
  whisperText: {
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 22,
  },
  callControlsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
    marginTop: 12,
  },
  controlItem: {
    alignItems: 'center',
    gap: 8,
  },
  controlCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  controlCircleActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#EF4444',
  },
  controlCircleInactive: {
    opacity: 0.5,
  },
  endCallCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  controlLabel: {
    fontWeight: '600',
  },
  textModeContainer: {
    alignItems: 'center',
    marginTop: 14,
  },
  textModeBtn: {
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderWidth: 1,
  },
  textModeBtnText: {
    fontWeight: '600',
  },
});