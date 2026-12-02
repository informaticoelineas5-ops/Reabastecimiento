import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { apiAuthStartGoogle, GOOGLE_ERROR_KEY } from '@/api/apiAuthClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff, BarChart3, Loader2, AlertCircle } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const navigate  = useNavigate();

  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState(() => { try { const m = sessionStorage.getItem(GOOGLE_ERROR_KEY); sessionStorage.removeItem(GOOGLE_ERROR_KEY); return m || ''; } catch { return ''; } });
  const [loading, setLoading]   = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try { await apiAuthStartGoogle(); }   // si todo va bien, el navegador se va a Google
    catch (err) { setError(err.message || 'No se pudo iniciar con Google.'); setGoogleLoading(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      const msg = err.message ?? '';
      setError(
        msg.includes('401') || msg.toLowerCase().includes('invalid') || msg.toLowerCase().includes('incorrect')
          ? 'Correo o contraseña incorrectos.'
          : msg || 'Error al iniciar sesión.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    // Siempre con los colores del modo oscuro (clase dark local): el acceso mantiene su diseño de fondo oscuro
    <div className="dark relative min-h-screen flex items-center justify-center bg-background text-foreground p-4 overflow-hidden">
      {/* Luces de fondo */}
      <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-primary/40 blur-3xl animate-[float-slow_9s_ease-in-out_infinite]" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-secondary/30 blur-3xl animate-[float-slow_11s_ease-in-out_infinite_reverse]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(var(--foreground) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
      {/* Card */}
      <div className="relative w-full max-w-sm page-enter">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="h-14 w-14 rounded-xl bg-primary flex items-center justify-center shadow-lg mb-4 animate-[float-slow_5s_ease-in-out_infinite] transition-transform hover:scale-110 hover:rotate-6">
            <BarChart3 size={28} className="text-primary-foreground" />
          </div>
          <p className="font-heading text-3xl font-extrabold tracking-wide"><span className="text-accent">E</span><span className="text-primary">líneas</span></p>
          <h1 className="mt-1 font-heading text-xl font-semibold tracking-tight text-foreground">Sistema de Reabastecimiento</h1>
        </div>

        {/* Form */}
        <div className="relative overflow-hidden bg-card/80 border border-border rounded-lg p-6 backdrop-blur-sm shadow-lg">
          {/* Franja con el degradado de marca (4 px) */}
          <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ backgroundImage: "var(--brand-gradient)" }} />
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-foreground/80 text-sm">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="usuario@empresa.com"
                required
                autoFocus
                className="h-11"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-foreground/80 text-sm">Contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="h-11 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                <AlertCircle size={14} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-11 text-sm font-semibold mt-2"
              disabled={loading}
            >
              {loading
                ? <><Loader2 size={15} className="mr-2 animate-spin" /> Entrando...</>
                : 'Iniciar sesión'
              }
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> o <span className="h-px flex-1 bg-border" />
          </div>
          <Button type="button" variant="outline" onClick={handleGoogle} disabled={googleLoading || loading}
            className="w-full h-11 text-sm font-semibold">
            {googleLoading
              ? <><Loader2 size={15} className="mr-2 animate-spin" /> Conectando con Google…</>
              : <><svg className="mr-2 h-4 w-4" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.100 0 24s.9 7.600 2.600 10.800l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.300 0 11.600-2.100 15.500-5.700l-7.500-5.800c-2.100 1.400-4.800 2.300-8 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg>Continuar con Google</>}
          </Button>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            ¿Sin acceso? Contacta al administrador del sistema.
          </p>
        </div>
      </div>
    </div>
  );
}
