import React, { useState, useEffect, useRef } from "react";
import { BackHandler, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenState, JournalRecord, UserProfileData } from "@/types";
import { StorageService, DEFAULT_PROFILE } from "@/services/storage";
import { apiService } from "@/services/apiService";
import { BottomNavDock } from "@/components/common/BottomNavDock";
import { useAppTheme } from "@/context/ThemeContext";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { ScreenTransition } from "@/components/common/ScreenTransition";

// Core Navigation Screens
import { SplashView } from "@/screens/onboarding/SplashView";
import { OnboardingView } from "@/screens/onboarding/OnboardingView";
import { AuthView } from "@/screens/onboarding/AuthView";
import { NameSetupView, DateOfBirthPayload } from "@/screens/onboarding/NameSetupView";
import { GenderSelectView } from "@/screens/onboarding/GenderSelectView";
import { HomeView } from "@/screens/HomeView";
import { ChatView } from "@/screens/ChatView";
import { JournalView } from "@/screens/JournalView";
import { InsightsView } from "@/screens/InsightsView";
import { ProfileView } from "@/screens/ProfileView";
import { MeditateView } from "@/screens/MeditateView";
import { VoiceCallView } from "@/screens/VoiceCallView";

// Profile Subviews & Feature Screens
import { AppearanceView } from "@/screens/profile/AppearanceView";
import { LanguageView } from "@/screens/profile/LanguageView";
import { NotificationsView } from "@/screens/profile/NotificationsView";
import { NotificationInboxView } from "@/screens/NotificationInboxView";
import { PrivacyView } from "@/screens/profile/PrivacyView";
import { ExportMemoriesView } from "@/screens/profile/ExportMemoriesView";
import { DeleteMemoriesView } from "@/screens/profile/DeleteMemoriesView";
import { SubscriptionView } from "@/screens/profile/SubscriptionView";
import { HelpView } from "@/screens/profile/HelpView";
import { AboutView } from "@/screens/profile/AboutView";
import { TermsView } from "@/screens/profile/TermsView";

const PARENT_SCREEN: Partial<Record<ScreenState, ScreenState>> = {
  "name-setup": "auth",
  "gender-select": "name-setup",
  chat: "home",
  voice: "home",
  journal: "home",
  insights: "home",
  profile: "home",
  meditate: "home",
  "notification-inbox": "home",
  appearance: "profile",
  language: "profile",
  notifications: "profile",
  privacy: "profile",
  "export-memories": "profile",
  "delete-memories": "profile",
  help: "profile",
  about: "profile",
};

function hasCompletedOnboarding(data?: {
  onboardingCompleted?: boolean;
  fullName?: string;
  name?: string;
  gender?: string;
}): boolean {
  if (!data) return false;
  if (data.onboardingCompleted) return true;
  const resolvedName = (data.fullName || data.name || "").trim();
  const hasValidName =
    Boolean(resolvedName) && resolvedName !== "User" && resolvedName !== "Aura Member";
  return hasValidName && Boolean(data.gender);
}

function MainNavigator() {
  const { colors, hydratePreferences } = useAppTheme();
  const { hydrateLanguage } = useLanguage();

  const [phase, setPhase] = useState<ScreenState>("splash");
  const [subscriptionReturnPhase, setSubscriptionReturnPhase] = useState<ScreenState>("profile");
  const [termsReturnPhase, setTermsReturnPhase] = useState<ScreenState>("profile");
  const [selectedEmotion, setSelectedEmotion] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileData>(DEFAULT_PROFILE);
  const [journals, setJournals] = useState<JournalRecord[]>([]);
  const profileRef = useRef<UserProfileData>(DEFAULT_PROFILE);

  const updateProfileState = (next: UserProfileData) => {
    profileRef.current = next;
    setProfile(next);
  };

  const loadData = async () => {
    try {
      const storedProfile = await StorageService.getProfile();
      if (storedProfile?.id) {
        setUserId(storedProfile.id);
        updateProfileState(storedProfile);

        const token = await apiService.getToken();
        if (token) {
          apiService
            .getMe()
            .then((res) => {
              if (res?.user) {
                const synced: UserProfileData = {
                  ...storedProfile,
                  name: res.user.fullName || storedProfile.name,
                  email: res.user.email || storedProfile.email,
                  gender: res.user.gender || storedProfile.gender,
                  avatarUrl: res.user.avatarUrl || storedProfile.avatarUrl,
                  dateOfBirth: res.user.dateOfBirth || storedProfile.dateOfBirth,
                  onboardingCompleted: hasCompletedOnboarding({
                    ...storedProfile,
                    ...res.user,
                  }),
                  preferences: res.user.preferences || storedProfile.preferences,
                  credits:
                    typeof res.user.credits === "number"
                      ? res.user.credits
                      : storedProfile.credits,
                  streak: res.user.streak ?? storedProfile.streak,
                  isPremium: res.user.subscription?.isPro ?? storedProfile.isPremium,
                };
                updateProfileState(synced);
                StorageService.saveProfile(synced);

                if (res.user.preferences) {
                  hydratePreferences(res.user.preferences);
                  hydrateLanguage(res.user.preferences.language);
                }
              }
            })
            .catch(() => {
              // Keep cached profile if offline
            });
        }
      }

      const [storedEmotion, storedJournals] = await Promise.all([
        StorageService.getSelectedEmotion(),
        StorageService.getJournals(),
      ]);

      if (storedEmotion) {
        setSelectedEmotion(storedEmotion);
      }

      if (storedJournals) {
        setJournals(storedJournals);
        if (!storedEmotion && storedJournals.length > 0 && !selectedEmotion) {
          setSelectedEmotion(storedJournals[0].mood || null);
        }
      }
    } catch {
      // Retain defaults if offline
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Intercept Android hardware back button / edge swipe gesture
  useEffect(() => {
    if (Platform.OS !== "android") return;

    const onHardwareBackPress = () => {
      if (phase === "subscription") {
        setPhase(subscriptionReturnPhase);
        return true;
      }
      if (phase === "terms") {
        setPhase(termsReturnPhase);
        return true;
      }

      const parent = PARENT_SCREEN[phase];
      if (parent) {
        setPhase(parent);
        return true;
      }

      // Root screens (splash, onboarding, auth, home): allow Android to close the app
      return false;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onHardwareBackPress);
    return () => sub.remove();
  }, [phase, subscriptionReturnPhase, termsReturnPhase]);

  const handleCreditsChange = (newCredits: number) => {
    setProfile((prev) => {
      const next: UserProfileData = { ...prev, credits: newCredits };
      profileRef.current = next;
      StorageService.saveProfile(next);
      return next;
    });
  };

  // 1. Google/Apple Auth Done -> route to home if onboarding already completed, otherwise name-setup
  const handleAuthSuccess = (userData: any, _isNewUser: boolean) => {
    const dbId = userData?.id || userData?._id;
    if (dbId) setUserId(dbId);

    const isComplete = hasCompletedOnboarding(userData);

    const updated: UserProfileData = {
      ...profileRef.current,
      id: dbId || profileRef.current.id,
      email: userData?.email || profileRef.current.email,
      name: userData?.fullName || profileRef.current.name,
      gender: userData?.gender || profileRef.current.gender,
      avatarUrl: userData?.avatarUrl || profileRef.current.avatarUrl,
      dateOfBirth: userData?.dateOfBirth || profileRef.current.dateOfBirth,
      onboardingCompleted: isComplete,
      preferences: userData?.preferences || profileRef.current.preferences,
      credits:
        typeof userData?.credits === "number"
          ? userData.credits
          : profileRef.current.credits,
      streak: userData?.streak ?? profileRef.current.streak,
      isPremium: userData?.subscription?.isPro ?? profileRef.current.isPremium,
    };
    updateProfileState(updated);
    StorageService.saveProfile(updated);

    if (userData?.preferences) {
      hydratePreferences(userData.preferences);
      hydrateLanguage(userData.preferences.language);
    }

    setPhase(isComplete ? "home" : "name-setup");
  };

  // 2. Name & Birthdate Setup Done -> strictly go to gender-select
  const handleNameComplete = async (name: string, dateOfBirth?: DateOfBirthPayload) => {
    const updated: UserProfileData = { ...profileRef.current, name, dateOfBirth };
    updateProfileState(updated);
    StorageService.saveProfile(updated);

    const activeUserId = userId || profileRef.current.id;
    if (activeUserId) {
      try {
        await apiService.updateProfile(activeUserId, { fullName: name, dateOfBirth });
      } catch (err) {
        console.warn("Backend name/birthdate sync error:", err);
      }
    }

    setPhase("gender-select");
  };

  // 3. Gender Setup Done -> mark onboardingCompleted & land on home
  const handleGenderComplete = async (gender: string) => {
    const updated: UserProfileData = {
      ...profileRef.current,
      gender,
      onboardingCompleted: true,
    };
    updateProfileState(updated);
    StorageService.saveProfile(updated);

    const activeUserId = userId || profileRef.current.id;
    if (activeUserId) {
      try {
        await apiService.updateProfile(activeUserId, {
          gender,
          onboardingCompleted: true,
        });
      } catch (err) {
        console.warn("Backend gender sync error:", err);
      }
    }

    setPhase("home");
  };

  const handleSignOut = () => {
    setUserId(null);
    updateProfileState(DEFAULT_PROFILE);
    setSelectedEmotion(null);
    setJournals([]);
  };

  const handleNavigate = (screen: ScreenState) => {
    if (screen === "subscription") {
      setSubscriptionReturnPhase(phase === "chat" ? "chat" : "profile");
    } else if (screen === "terms") {
      setTermsReturnPhase(phase === "about" ? "about" : "profile");
    }
    setPhase(screen);
  };

  const isMainTab = [
    "home",
    "chat",
    "voice",
    "journal",
    "insights",
    "profile",
  ].includes(phase);

  return (
    <SafeAreaView
      style={[styles.canvasContainer, { backgroundColor: colors.background }]}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>
        <ScreenTransition screenKey={phase}>
          {/* Onboarding Sequence */}
          {phase === "splash" && (
            <SplashView
              onNext={() => {
                const latest = profileRef.current;
                if (latest.id && hasCompletedOnboarding(latest)) {
                  setPhase("home");
                } else if (latest.id) {
                  setPhase("name-setup");
                } else {
                  setPhase("onboarding");
                }
              }}
            />
          )}
          {phase === "onboarding" && (
            <OnboardingView onComplete={() => setPhase("auth")} />
          )}
          {phase === "auth" && (
            <AuthView
              onSuccess={handleAuthSuccess}
              onGuestContinue={() => setPhase("name-setup")}
            />
          )}
          {phase === "name-setup" && (
            <NameSetupView
              initialName={
                profile.name === "User" || profile.name === "Aura Member" ? "" : profile.name
              }
              initialBirthday={profile.dateOfBirth}
              onBack={() => setPhase("auth")}
              onNext={handleNameComplete}
            />
          )}
          {phase === "gender-select" && (
            <GenderSelectView
              onBack={() => setPhase("name-setup")}
              onComplete={handleGenderComplete}
            />
          )}

          {/* Core App */}
          {phase === "home" && (
            <HomeView
              userName={profile.name}
              selectedEmotion={selectedEmotion}
              onSelectEmotion={(emotion) => {
                setSelectedEmotion(emotion);
                StorageService.saveSelectedEmotion(emotion);
              }}
              streak={profile.streak}
              onNavigate={(screen) => {
                if (screen === "notifications") {
                  setPhase("notification-inbox");
                } else {
                  handleNavigate(screen);
                }
              }}
            />
          )}
          {phase === "chat" && (
            <ChatView
              userMood={selectedEmotion}
              credits={profile.credits}
              onCreditsChange={handleCreditsChange}
              onOpenTopUp={() => {
                setSubscriptionReturnPhase("chat");
                setPhase("subscription");
              }}
            />
          )}
          {phase === "journal" && (
            <JournalView
              journals={journals}
              initialMood={selectedEmotion}
              onRefreshJournals={loadData}
            />
          )}
          {phase === "insights" && <InsightsView />}
          {phase === "profile" && (
            <ProfileView
              profile={profile}
              onNavigate={handleNavigate}
              onSignOut={handleSignOut}
            />
          )}
          {phase === "voice" && (
            <VoiceCallView
              onBack={() => setPhase("home")}
              onNavigate={handleNavigate}
              detectedMood={selectedEmotion ? `${selectedEmotion} detected` : "Ready to listen"}
              onCreditsChange={handleCreditsChange}
            />
          )}

          {/* Subscreens */}
          {phase === "meditate" && (
            <MeditateView onBack={() => setPhase("home")} />
          )}
          {phase === "notification-inbox" && (
            <NotificationInboxView
              onBack={() => setPhase("home")}
              onNavigate={handleNavigate}
            />
          )}
          {phase === "appearance" && (
            <AppearanceView onBack={() => setPhase("profile")} />
          )}
          {phase === "language" && (
            <LanguageView onBack={() => setPhase("profile")} />
          )}
          {phase === "notifications" && (
            <NotificationsView onBack={() => setPhase("profile")} />
          )}
          {phase === "privacy" && (
            <PrivacyView onBack={() => setPhase("profile")} />
          )}
          {phase === "export-memories" && (
            <ExportMemoriesView onBack={() => setPhase("profile")} />
          )}
          {phase === "delete-memories" && (
            <DeleteMemoriesView onBack={() => setPhase("profile")} />
          )}
          {phase === "subscription" && (
            <SubscriptionView
              onBack={() => setPhase(subscriptionReturnPhase)}
              isPremium={profile.isPremium}
              credits={profile.credits}
              userEmail={profile.email}
              userName={profile.name}
              onCreditsUpdated={handleCreditsChange}
            />
          )}
          {phase === "help" && <HelpView onBack={() => setPhase("profile")} />}
          {phase === "about" && (
            <AboutView onBack={() => setPhase("profile")} onNavigate={handleNavigate} />
          )}
          {phase === "terms" && (
            <TermsView onBack={() => setPhase(termsReturnPhase)} />
          )}
        </ScreenTransition>
      </View>

      {isMainTab && (
        <BottomNavDock activeScreen={phase} onNavigate={handleNavigate} />
      )}
    </SafeAreaView>
  );
}

export default function Index() {
  return (
    <LanguageProvider>
      <MainNavigator />
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  canvasContainer: {
    flex: 1,
  },
});