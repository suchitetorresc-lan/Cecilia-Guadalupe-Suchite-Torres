import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { BowDivider, RibbonBow } from '../components/Motifs.tsx';
import {
  claimLocalAdminAccount,
  getActiveAuthSource,
  loginAccount,
  registerClientAccount,
  type AuthSessionResult,
} from '../services/dataAdapter.ts';
import type { ScreenId } from '../types.ts';

interface AuthScreensProps {
  mode: 'login' | 'register';
  adminConfigured: boolean;
  notice?: string;
  onNavigate: (screen: ScreenId) => void;
  onAuthenticated: (session: AuthSessionResult) => void;
}

export function AuthScreens({
  mode,
  adminConfigured,
  notice,
  onNavigate,
  onAuthenticated,
}: AuthScreensProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [adminMode, setAdminMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const authSource = getActiveAuthSource();
  const canClaimLocalAdmin = !adminConfigured && authSource === 'local';
  const isAdminClaimActive = adminMode && canClaimLocalAdmin;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register' || isAdminClaimActive) {
      if (name.trim().length < 2 || name.trim().length > 120) {
        setError('Ingresa tu nombre completo (entre 2 y 120 caracteres).');
        return;
      }
      if (password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isAdminClaimActive
        ? await claimLocalAdminAccount({ name, email, password })
        : mode === 'register'
          ? await registerClientAccount({ name, email, phone, address, password })
          : await loginAccount(email, password);

      onAuthenticated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la operación.');
    } finally {
      setSubmitting(false);
    }
  };

  const title = isAdminClaimActive
    ? 'Configurar cuenta de Administrador'
    : mode === 'register'
      ? 'Crear cuenta en Dulcette'
      : 'Bienvenida de vuelta';

  const subtitle = isAdminClaimActive
    ? 'Primer acceso: define el correo y contraseña del administrador de la pastelería.'
    : mode === 'register'
      ? 'Regístrate gratis para realizar pedidos, personalizar dedicatorias y consultar tu historial.'
      : 'Inicia sesión como cliente o administrador para continuar.';

  return (
    <main className="max-w-xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
      <div className="bg-[#FFF9F5] border border-[#EBC5CF] rounded-2xl p-6 sm:p-10">
        <div className="text-center">
          <div className="inline-flex justify-center">
            <RibbonBow className="w-8 h-5 text-[#87515D]" />
          </div>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-semibold text-[#432D2B]">
            {title}
          </h1>
          <p className="mt-2 text-sm text-[#6D4C48]">{subtitle}</p>
        </div>

        <BowDivider className="my-6" />

        {(error || notice) && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-lg bg-[#87515D]/10 border border-[#87515D]/35 text-sm text-[#87515D]"
          >
            {error || notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {(mode === 'register' || isAdminClaimActive) && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-[#432D2B] mb-1.5">
                Nombre completo
              </label>
              <input
                id="auth-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Ana Sofía Morales"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-[#432D2B] mb-1.5">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
            />
          </div>

          {mode === 'register' && !isAdminClaimActive && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-[#432D2B] mb-1.5">
                  Teléfono
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="55 1234 5678"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
                />
              </div>
              <div>
                <label htmlFor="auth-address" className="block text-sm font-medium text-[#432D2B] mb-1.5">
                  Dirección de entrega (opcional)
                </label>
                <input
                  id="auth-address"
                  type="text"
                  maxLength={240}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Calle, número y colonia"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-[#432D2B] mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 pr-11 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
              />
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6D4C48] hover:text-[#87515D] cursor-pointer"
                aria-label={showPass ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {(mode === 'register' || isAdminClaimActive) && (
            <div>
              <label htmlFor="auth-confirm" className="block text-sm font-medium text-[#432D2B] mb-1.5">
                Confirmar contraseña
              </label>
              <input
                id="auth-confirm"
                type={showPass ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite tu contraseña"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#D8B9A5] text-sm text-[#432D2B] focus:outline-none focus:ring-2 focus:ring-[#87515D]/40 focus:border-[#87515D]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-3 px-4 rounded-lg bg-[#87515D] text-[#FFF9F5] text-sm font-medium hover:bg-[#6D4C48] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Procesando...'
              : isAdminClaimActive
                ? 'Crear cuenta de Administrador'
                : mode === 'register'
                  ? 'Registrarme'
                  : 'Iniciar sesión'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#EBC5CF]/70 flex flex-col gap-3 text-center text-sm text-[#6D4C48]">
          {!isAdminClaimActive && mode === 'login' && (
            <p>
              ¿Primera vez en Dulcette?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onNavigate('register');
                }}
                className="font-medium text-[#87515D] hover:underline cursor-pointer"
              >
                Crear cuenta de cliente
              </button>
            </p>
          )}

          {!isAdminClaimActive && mode === 'register' && (
            <p>
              ¿Ya tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onNavigate('login');
                }}
                className="font-medium text-[#87515D] hover:underline cursor-pointer"
              >
                Iniciar sesión
              </button>
            </p>
          )}

          {canClaimLocalAdmin && (
            <div className="mt-2 p-4 rounded-xl bg-[#F7E4E8]/60 border border-[#EBC5CF] text-left">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-[#87515D] shrink-0 mt-0.5" />
                <div className="text-xs text-[#6D4C48] flex-1">
                  <p className="font-semibold text-[#432D2B]">
                    Acceso inicial de Administrador disponible
                  </p>
                  <p className="mt-0.5">
                    Aún no hay una cuenta de administrador registrada en este entorno.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setAdminMode((prev) => !prev);
                    }}
                    className="mt-2 font-medium text-[#87515D] hover:underline cursor-pointer"
                  >
                    {adminMode ? 'Volver al ingreso normal' : 'Configurar cuenta de Administrador ahora'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
