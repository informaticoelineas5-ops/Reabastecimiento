import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { tokenStore } from '@/api/tokenStore';
import { apiAuthLogin, apiAuthClearTokens, apiAuthGooglePending, apiAuthCompleteGoogle, GOOGLE_ERROR_KEY } from '@/api/apiAuthClient';
import { base44 } from '@/api/supabaseClient';
import { queryClientInstance } from '@/lib/query-client';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user,            setUser]            = useState(null);
  const [userProfile,     setUserProfile]     = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth,   setIsLoadingAuth]   = useState(true);

  const loadSession = useCallback(async () => {
    // Venimos de «Continuar con Google»: se cierra el intercambio de sesión antes de leer el usuario
    if (apiAuthGooglePending()) { try { await apiAuthCompleteGoogle(); queryClientInstance.clear(); } catch { /* el mensaje queda para la pantalla de login */ } }
    const token = tokenStore.get();
    if (!token) {
      setUser(null);
      setUserProfile(null);
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      return;
    }
    try {
      const profile = await base44.auth.me();
      setUser({ id: profile.id, email: profile.email });
      setUserProfile(profile);
      setIsAuthenticated(true);
    } catch (err) {
      apiAuthClearTokens();
      // Sin rol (o permisos no verificables): se avisa en la pantalla de login
      if (err?.code === 'NO_ROLES' || err?.code === 'ROLES_UNAVAILABLE') {
        try { sessionStorage.setItem(GOOGLE_ERROR_KEY, err.message); } catch { /* sin almacenamiento */ }
      }
      setUser(null);
      setUserProfile(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);

  const login = useCallback(async (email, password) => {
    await apiAuthLogin(email, password);
    queryClientInstance.clear();   // otro usuario puede entrar en el mismo navegador: se empieza sin datos ajenos
    // El rol se lee siempre de Identity (me()): si no tiene ninguno, no entra y el error llega al formulario
    try {
      const profile = await base44.auth.me();
      setUser({ id: profile.id, email: profile.email });
      setUserProfile(profile);
      setIsAuthenticated(true);
      setIsLoadingAuth(false);
    } catch (err) {
      apiAuthClearTokens();
      if (err?.code === 'NO_ROLES' || err?.code === 'ROLES_UNAVAILABLE') throw err;
      await loadSession();
    }
  }, [loadSession]);

  const logout = useCallback(() => {
    apiAuthClearTokens();
    queryClientInstance.clear();   // nada del usuario anterior queda en caché
    setUser(null);
    setUserProfile(null);
    setIsAuthenticated(false);
  }, []);

  const refreshProfile = useCallback(() => loadSession(), [loadSession]);

  return (
    <AuthContext.Provider value={{
      user,
      userProfile,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError: (!isAuthenticated && !isLoadingAuth)
        ? { type: 'auth_required' }
        : null,
      appPublicSettings: null,
      login,
      logout,
      refreshProfile,
      navigateToLogin: () => {},
      checkAppState:   () => {},
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
