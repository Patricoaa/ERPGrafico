"use client";

import type React from "react";
import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import {useRouter} from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { AUTH_UNAUTHORIZED_EVENT, AUTH_FORBIDDEN_EVENT } from "@/lib/api";
import { authApi } from "@/hooks/authApi";
import { clearViewModePreference, preloadViewModePreference } from "@/hooks/viewModePreferenceQuery";
import { useTheme } from "next-themes";
import { setClientToken, setClientRefreshToken, removeClientTokens, getClientToken } from "@/lib/client-token";
import { SessionExpiredModal } from "@/components/auth/SessionExpiredModal";
import type { AppGroup } from "@/types/entities";

interface User {
    id: number;
    username: string;
    first_name: string;
    last_name: string;
    email: string;
    is_superuser: boolean;
    groups: AppGroup[];
    permissions: string[];
    theme: 'light' | 'dark' | 'system';
}

interface AuthContextType {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    /** El servidor no respondió al restaurar la sesión (429, 5xx, red): las credenciales siguen guardadas. */
    connectionError?: boolean;
    retrySession?: () => Promise<void>;
    login: (token: string) => Promise<void>;
    logout: () => void;
    can: (permission: string) => boolean;
    hasPermission: (permission: string) => boolean;
    updateUser: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [connectionError, setConnectionError] = useState(false);
    // Sesión vencida con una pantalla abierta: se pide la clave en un diálogo, sin navegar (P1-16).
    const [sessionExpired, setSessionExpired] = useState(false);
    const router = useRouter();

    const { setTheme } = useTheme();

    // Use a ref to break the dependency chain: next-themes@0.4.x memoizes setTheme
    // with useCallback(fn, [theme]), causing its reference to change on every theme
    // transition. Without the ref, fetchUser would re-create -> effect re-runs ->
    // re-reads stale server theme -> setTheme -> infinite light/dark oscillation.
    const userRef = useRef<User | null>(null);
    useEffect(() => { userRef.current = user; }, [user]);

    const setThemeRef = useRef(setTheme);
    useEffect(() => { setThemeRef.current = setTheme; }, [setTheme]);

    // Single source of truth for resolving the current session from a stored token.
    // Used both on mount (session restore) and after login. Keeping one path with one
    // endpoint avoids the divergence that previously called a non-existent /core/me/.
    const fetchUser = useCallback(async () => {
        try {
            const token = getClientToken();
            if (!token) {
                setUser(null);
                setIsAuthenticated(false);
                setConnectionError(false);
                return;
            }

            // En paralelo con la sesión: decide si las colecciones cargan como tabla o tarjetas (ADR-0247).
            const viewModeReady = preloadViewModePreference();
            const userData = await authApi.getCurrentUser();
            await viewModeReady;
            setUser(userData);
            setIsAuthenticated(true);
            setConnectionError(false);

            // Automatically synchronize theme with server-persisted preference
            if (userData.theme) {
                setThemeRef.current(userData.theme);
            }
        } catch (error) {
            console.error("Auth init error:", error);
            setUser(null);
            setIsAuthenticated(false);
            // Only discard credentials when the server explicitly rejects them.
            // A transient network failure or 5xx must not log the user out.
            const status = axios.isAxiosError(error) ? error.response?.status : undefined;
            const rejected = status === 401 || status === 403;
            if (rejected) removeClientTokens();
            setConnectionError(!rejected);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        // Session restore on mount: legitimately syncs React state from
        // localStorage + the server (the canonical use case for an effect).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchUser();
    }, [fetchUser]);

    // Listen for forced logout from outside React (e.g., token refresh failure
    // in the Axios interceptor). When the interceptor determines the session
    // is unrecoverable it dispatches a window event to bridge the gap between
    // its non-React scope and our React state.
    useEffect(() => {
        const handleUnauthorized = () => {
            if (userRef.current) {
                setSessionExpired(true);
                return;
            }
            setUser(null);
            setIsAuthenticated(false);
            setConnectionError(false);
            router.push("/login");
        };
        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
        return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    }, [router]);

    // Listen for 403 Forbidden responses from outside React. Unlike 401 (session
    // expired), a 403 means the session is valid but the action is not allowed —
    // show a toast and leave the user logged in.
    useEffect(() => {
        const handleForbidden = () => {
            toast.error("No tienes permiso para realizar esta acción.");
        };
        window.addEventListener(AUTH_FORBIDDEN_EVENT, handleForbidden);
        return () => window.removeEventListener(AUTH_FORBIDDEN_EVENT, handleForbidden);
    }, []);

    const login = async (token: string) => {
        setClientToken(token);
        setIsLoading(true);
        await fetchUser();
    };

    const restoreSession = (tokens: { access: string; refresh?: string }) => {
        setClientToken(tokens.access);
        if (tokens.refresh) setClientRefreshToken(tokens.refresh);
        setSessionExpired(false);
        toast.success("Sesión restablecida. Puedes repetir la acción que quedó pendiente.");
    };

    const logout = () => {
        setSessionExpired(false);
        // Clear backend HttpOnly cookie
        authApi.logout().catch(() => {
            // Best-effort: cookie also expires after max-age
        });
        removeClientTokens();
        clearViewModePreference();
        setUser(null);
        setIsAuthenticated(false);
        setConnectionError(false);
        router.push("/login");
    };

    const can = useCallback((permission: string): boolean => {
        if (!user) return false;
        return user.is_superuser || user.permissions.includes(permission);
    }, [user]);

    const hasPermission = can;

    const updateUser = (updatedFields: Partial<User>) => {
        setUser(prev => prev ? { ...prev, ...updatedFields } : null);
    };

    return (
        <AuthContext.Provider value={{ user, isAuthenticated, isLoading, connectionError, retrySession: fetchUser, login, logout, can, hasPermission, updateUser }}>
            {children}
            {user && (
                <SessionExpiredModal
                    open={sessionExpired}
                    username={user.username}
                    onRestored={restoreSession}
                    onLogout={logout}
                />
            )}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
};
