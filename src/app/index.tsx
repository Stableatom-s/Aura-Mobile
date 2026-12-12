import React, { useState, useEffect, useRef } from "react";
import { StyleSheet, View, SafeAreaView } from "react-native";
import { Colors } from "@/constants/colors";
import { ScreenState, JournalRecord, UserProfileData } from "@/types";
import { StorageService, DEFAULT_PROFILE } from "@/services/storage";
import { apiService } from "@/services/apiService";
import { BottomNavDock } from "@/components/common/BottomNavDock";
import { LanguageProvider } from "@/context/LanguageContext";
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
import { VoiceModalView } from "@/screens/modals/VoiceModalView";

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
  const [phase, setPhase] = useState<ScreenState>("splash");
  const [subscriptionReturnPhase, setSubscriptionReturnPhase] = useState<ScreenState>("profile");
  const [selectedEmotion, setSelectedEmotion] = useState<string | null>("Happy");
  const [showVoiceModal, setShowVoiceModal] = useState<boolean>(false);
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

        // Refresh latest credit balance & profile from MongoDB in the background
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
              }
            })
            .catch(() => {
              // Keep cached profile if offline
            });
        }
      }

      const storedJournals = await StorageService.getJournals();
      if (storedJournals) {
        setJournals(storedJournals);
      }
    } catch {
      // Retain defaults if offline
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
    const resolvedName = userData?.fullName || profileRef.current.name;

    const updated: UserProfileData = {
      ...profileRef.current,
      id: dbId || profileRef.current.id,
      email: userData?.email || profileRef.current.email,
      name: resolvedName,
      gender: userData?.gender || profileRef.current.gender,
      avatarUrl: userData?.avatarUrl || profileRef.current.avatarUrl,
      dateOfBirth: userData?.dateOfBirth || profileRef.current.dateOfBirth,
      onboardingCompleted: isComplete,
      preferences: userData?.preferences || profileRef.current.preferences,
      credits:
        typeof userData?.credits === "number"
          ? userData.credits
          : profileRef.current.credits ?? 20,
      streak: userData?.streak ?? profileRef.current.streak,
      isPremium: userData?.subscription?.isPro ?? profileRef.current.isPremium,
    };
    updateProfileState(updated);
    StorageService.saveProfile(updated);

    apiService.logActivity("login", `${resolvedName || "Aura Member"} signed in`);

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
        } as any);
      } catch (err) {
        console.warn("Backend gender sync error:", err);
      }
    }

    setPhase("home");
  };

  // Emit mood check-in events to the live web console feed
  const handleSelectEmotion = (emotion: string | null) => {
    setSelectedEmotion(emotion);
    if (emotion) {
      apiService.logActivity("mood", `Selected mood: ${emotion}`, { mood: emotion });
    }
  };

  // Emit live voice & meditation session events when navigating
  const handleNavigate = (screen: ScreenState) => {
    if (screen === "subscription") {
      setSubscriptionReturnPhase("profile");
    }
    if (screen === "voice" && phase !== "voice") {
      apiService.logActivity("voice", "Started a live voice assistant session", {
        mood: selectedEmotion || "Calm",
      });
    } else if (screen === "meditate" && phase !== "meditate") {
      apiService.logActivity("meditate", "Started a guided meditation session", {
        mood: selectedEmotion || "Calm",
      });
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
    <SafeAreaView style={styles.canvasContainer}>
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
              onSelectEmotion={handleSelectEmotion}
              streak={profile.streak}
              onNavigate={(screen) => {
                if (screen === "notifications") {
                  setPhase("notification-inbox" as ScreenState);
                } else {
                  handleNavigate(screen as ScreenState);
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
            <JournalView journals={journals} onRefreshJournals={loadData} />
          )}
          {phase === "insights" && <InsightsView />}
          {phase === "profile" && (
            <ProfileView profile={profile} onNavigate={handleNavigate} />
          )}
          {phase === "voice" && (
            <VoiceCallView
              onBack={() => setPhase("home")}
              onNavigate={handleNavigate}
              detectedMood={`${selectedEmotion || "Calm"} detected`}
            />
          )}

          {/* Subscreens */}
          {phase === "meditate" && (
            <MeditateView onBack={() => setPhase("home")} />
          )}
          {phase === "notification-inbox" && (
            <NotificationInboxView onBack={() => setPhase("home")} />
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
          {phase === "terms" && <TermsView onBack={() => setPhase("profile")} />}
        </ScreenTransition>
      </View>

      {showVoiceModal && (
        <VoiceModalView onClose={() => setShowVoiceModal(false)} />
      )}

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
    backgroundColor: Colors.background,
  },
});