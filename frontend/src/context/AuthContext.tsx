import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from '../types';
import { apiRequest, getStoredToken, setStoredToken } from '../services/api';
import { disconnectSocket, reconnectSocketWithToken } from '../services/socket';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  login: (identifier: string, password: string) => Promise<User>;
  register: (formData: FormData) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  toggleFavourite: (songId: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: User }>('/auth/me');
      setUser(data.user);
      reconnectSocketWithToken();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier: string, password: string): Promise<User> => {
    const data = await apiRequest<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setStoredToken(data.token);
    setUser(data.user);
    reconnectSocketWithToken();
    return data.user;
  };

  const register = async (formData: FormData): Promise<User> => {
    const data = await apiRequest<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: formData,
    });
    setStoredToken(data.token);
    setUser(data.user);
    reconnectSocketWithToken();
    return data.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    disconnectSocket();
  };

  const toggleFavourite = async (songId: string): Promise<boolean> => {
    const res = await apiRequest<{ isFavourite: boolean; favourites: string[] }>(
      `/users/favourites/${songId}`,
      { method: 'POST' }
    );
    setUser((prev) => (prev ? { ...prev, favourites: res.favourites } : prev));
    return res.isFavourite;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, setUser, login, register, logout, refreshUser, toggleFavourite }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
