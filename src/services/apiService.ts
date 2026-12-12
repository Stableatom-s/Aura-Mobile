import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Set EXPO_PUBLIC_API_URL in root .env (e.g. https://aura-mobile-pi.vercel.app/api) for physical devices
const DEV_LAN_IP = '192.168.1.100';
const USE_PHYSICAL_DEVICE = true;

const FALLBACK_BASE_URL = Platform.select({
  android: USE_PHYSICAL_DEVICE ? `http://${DEV_LAN_IP}:5001/api` : 'http://10.0.2.2:5001/api',
  ios: 'http://localhost:5001/api',
  default: 'http://localhost:5001/api',
});

export const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || FALLBACK_BASE_URL!).replace(/\/$/, '');

const TOKEN_KEY = '@aura_session_token';

export type ActivityEventType = 'login' | 'mood' | 'chat' | 'voice' | 'journal' | 'meditate';

export function getDeviceTelemetry() {
  const constants = (Platform.constants || {}) as Record<string, any>;
  const brand = String(constants.Brand || constants.Manufacturer || '').trim();
  const model = String(constants.Model || '').trim();
  const expoDeviceName = String(Constants.deviceName || '').trim();

  let phoneName = '';
  if (Platform.OS === 'android') {
    const formattedBrand = brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : '';
    const brandModel =
      model && formattedBrand && !model.toLowerCase().startsWith(formattedBrand.toLowerCase())
        ? `${formattedBrand} ${model}`.trim()
        : model || formattedBrand;

    const isGenericExpoName =
      !expoDeviceName ||
      ['android', 'unknown', 'localhost', 'sdk_gphone'].some((g) =>
        expoDeviceName.toLowerCase().includes(g)
      );

    if (
      !isGenericExpoName &&
      brandModel &&
      expoDeviceName.toLowerCase() !== brandModel.toLowerCase()
    ) {
      phoneName = `${expoDeviceName} (${brandModel})`;
    } else if (!isGenericExpoName) {
      phoneName = expoDeviceName;
    } else {
      phoneName = brandModel || 'Android Phone';
    }
  } else if (Platform.OS === 'ios') {
    phoneName = expoDeviceName || model || 'iPhone';
  } else {
    phoneName = 'Web Browser';
  }

  const appVersion =
    Constants.expoConfig?.version ||
    (Constants as any).nativeAppVersion ||
    '1.0.0';

  return {
    deviceName: phoneName,
    appVersion,
  };
}

async function parseJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned non-JSON response (${res.status}): ${text.slice(0, 120)}`);
  }
}

export const apiService = {
  async setToken(token: string): Promise<void> {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  },

  async getToken(): Promise<string | null> {
    return await AsyncStorage.getItem(TOKEN_KEY);
  },

  async clearToken(): Promise<void> {
    await AsyncStorage.removeItem(TOKEN_KEY);
  },

  // ─── Live Activity Telemetry (Web Console Feed) ───
  async logActivity(
    type: ActivityEventType,
    summary: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      const token = await this.getToken();
      if (!token) return;

      const telemetry = getDeviceTelemetry();

      await fetch(`${BASE_URL}/activity`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'x-device-name': telemetry.deviceName,
          'x-app-version': telemetry.appVersion,
        },
        body: JSON.stringify({
          type,
          summary,
          ...telemetry,
          metadata: { ...telemetry, ...metadata },
        }),
      });
    } catch {
      // Non-blocking telemetry
    }
  },

  // ─── Authentication & Profile ───
  async getMe() {
    const token = await this.getToken();
    const telemetry = getDeviceTelemetry();
    const res = await fetch(`${BASE_URL}/auth/me`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-device-name': telemetry.deviceName,
        'x-app-version': telemetry.appVersion,
      },
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to refresh user profile');
    }
    return data;
  },

  async authenticateWithGoogle(idToken: string) {
    const telemetry = getDeviceTelemetry();
    const res = await fetch(`${BASE_URL}/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-name': telemetry.deviceName,
        'x-app-version': telemetry.appVersion,
      },
      body: JSON.stringify({ idToken, ...telemetry }),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to authenticate with Google');
    }

    if (data.token) {
      await this.setToken(data.token);
    }

    return data;
  },

  async authenticateWithApple(
    identityToken: string,
    userMetadata?: { name?: { firstName?: string; lastName?: string } }
  ) {
    const telemetry = getDeviceTelemetry();
    const res = await fetch(`${BASE_URL}/auth/apple`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-name': telemetry.deviceName,
        'x-app-version': telemetry.appVersion,
      },
      body: JSON.stringify({ identityToken, user: userMetadata, ...telemetry }),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to authenticate with Apple');
    }

    if (data.token) {
      await this.setToken(data.token);
    }

    return data;
  },

  async updateProfile(
    userId: string,
    data: {
      fullName?: string;
      gender?: string;
      dateOfBirth?: { month: string; day: number; year: number };
      preferences?: {
        theme?: 'dark' | 'light' | 'auto';
        accentColor?: string;
        fontSize?: 'small' | 'medium' | 'large';
        language?: 'en' | 'hi';
        dailyReminders?: boolean;
        hapticFeedback?: boolean;
      };
    }
  ) {
    const token = await this.getToken();
    const telemetry = getDeviceTelemetry();
    const res = await fetch(`${BASE_URL}/auth/profile/${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-device-name': telemetry.deviceName,
        'x-app-version': telemetry.appVersion,
      },
      body: JSON.stringify({ ...data, ...telemetry }),
    });

    const resData = await parseJsonSafe(res);
    if (!res.ok || !resData.success) {
      throw new Error(resData.message || 'Failed to update profile');
    }
    return resData;
  },

  // ─── Journal Cloud Sync ───
  async getJournalEntries() {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/journal`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to fetch journal entries');
    }
    return data;
  },

  async createJournalEntry(data: {
    emotion: string;
    reflectionText: string;
    tags?: string[];
    sentimentScore?: number;
  }) {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/journal`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    });

    const resData = await parseJsonSafe(res);
    if (!res.ok || !resData.success) {
      throw new Error(resData.message || 'Failed to save journal entry');
    }

    this.logActivity('journal', `Saved journal entry (${data.emotion})`, {
      emotion: data.emotion,
    });

    return resData;
  },

  async deleteJournalEntry(entryId: string) {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/journal/${entryId}`, {
      method: 'DELETE',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to delete journal entry');
    }
    return data;
  },

  // ─── Credits & Razorpay Payments ───
  async getCreditPacks() {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/payments/packs`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to load credit packs');
    }
    return data;
  },

  async createCreditOrder(packId: string) {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/payments/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ packId }),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to create payment order');
    }
    return data;
  },

  async verifyCreditPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const token = await this.getToken();
    const res = await fetch(`${BASE_URL}/payments/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(res);
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Payment verification failed');
    }
    return data;
  },

  // ─── Gemini AI Streaming Chat ───
  async streamChatMessage(
    params: {
      message: string;
      moodContext?: string | null;
      conversationHistory?: Array<{ sender: 'user' | 'ai'; text: string }>;
    },
    onChunk: (chunkText: string) => void,
    onCreditsUpdate?: (creditsRemaining: number) => void
  ): Promise<void> {
    const token = await this.getToken();
    const telemetry = getDeviceTelemetry();

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE_URL}/chat/stream`);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('x-device-name', telemetry.deviceName);
      xhr.setRequestHeader('x-app-version', telemetry.appVersion);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      let seenBytes = 0;
      let sseBuffer = '';

      const processBuffer = (flushAll = false) => {
        const lines = sseBuffer.split('\n');
        sseBuffer = flushAll ? '' : lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data: ')) continue;

          const payload = line.slice(6).trim();
          if (!payload || payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            if (parsed.error) {
              reject(new Error(parsed.error));
              return;
            }
            if (typeof parsed.creditsRemaining === 'number') {
              onCreditsUpdate?.(parsed.creditsRemaining);
            }
            if (parsed.text) {
              onChunk(parsed.text);
            }
          } catch {
            if (!flushAll) {
              sseBuffer = `${rawLine}\n${sseBuffer}`;
            }
          }
        }
      };

      xhr.onprogress = () => {
        const newData = xhr.responseText.substring(seenBytes);
        seenBytes = xhr.responseText.length;
        sseBuffer += newData;
        processBuffer(false);
      };

      xhr.onload = () => {
        const remaining = xhr.responseText.substring(seenBytes);
        if (remaining) {
          sseBuffer += remaining;
        }
        processBuffer(true);

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
          return;
        }

        let errMessage = `Chat stream failed with status ${xhr.status}`;
        let errCode: string | undefined;
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson?.message) errMessage = errJson.message;
          if (errJson?.code) errCode = errJson.code;
        } catch {
          // Keep status message
        }

        const err = new Error(errMessage);
        (err as any).code = errCode || (xhr.status === 402 ? 'INSUFFICIENT_CREDITS' : undefined);
        (err as any).status = xhr.status;
        reject(err);
      };

      xhr.onerror = () => {
        reject(new Error('Network error while streaming AI response'));
      };

      xhr.send(JSON.stringify({ ...params, ...telemetry }));
    });
  },
};