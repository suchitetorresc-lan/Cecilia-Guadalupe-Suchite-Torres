import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileCheck2,
  Play,
  ShieldCheck,
  SkipForward,
  X,
} from 'lucide-react';
import {
  executeCatalogMigrationToFirestore,
  prepareCatalogMigrationToFirestore,
  runCatalogPermissionsDiagnostic,
} from '../services/dataAdapter.ts';
import type {
  CatalogMigrationSummary,
  CatalogPermissionsDiagnostic,
  ProductMigrationStatus,
} from '../types.ts';
import { formatCurrency } from '../utils/format.ts';

interface CatalogMigrationPanelProps {
  token: string;
  onClose: () => void;
  onMigrationCompleted?: () => Promise<void>;
}

function getStatusLabel(status: ProductMigrationStatus): {
  text: string;
  className: string;
} {
  switch (status) {
    case 'migrated':
      return {
        text: 'Migrado',
        className: 'bg-[#DCFCE7]/80 border-[#86EFAC] text-[#166534]',
      };
    case 'skipped':
      return {
        text: 'Omitido',
        className: 'bg-[#FEF3C7]/80 border-[#FCD34D] text-[#92400E]',
      };
    case 'error':
      return {
        text: 'Error',
        className: 'bg-[#FEE2E2]/80 border-[#FCA5A5] text-[#991B1B]',
      };
    default:
      return {
        text: 'Preparado',
        className: 'bg-[#F7E4E8] border-[#EBC5CF] text-[#6D4C48]',
      };
  }
}

export function CatalogMigrationPanel({
  token,
  onClose,
  onMigrationCompleted,
}: CatalogMigrationPanelProps) {
  const [summary, setSummary] = useState<CatalogMigrationSummary | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [confirmedExecution, setConfirmedExecution] = useState(false);
  const [error, setError] = useState('');
  const [diagnostic, setDiagnostic] = useState<CatalogPermissionsDiagnostic | null>(null);
  const [checkingPermissions, setCheckingPermissions] = useState(false);
  const [diagnosticError, setDiagnosticError] = useState('');

  const handleCheckPermissions = async () => {
    setDiagnosticError('');
    setCheckingPermissions(true);
    try {
      const result = await runCatalogPermissionsDiagnostic();
      setDiagnostic(result);
    } catch (err) {
      setDiagnosticError(
        err instanceof Error
          ? err.message
          : 'No se pudo ejecutar la comprobación de permisos en Firestore.'
      );
    } finally {
      setCheckingPermissions(false);
    }
  };

  const handlePrepare = async () => {
    setError('');
    setConfirmedExecution(false);
    setPreparing(true);
    try {
      const result = await prepareCatalogMigrationToFirestore(token);
      setSummary(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo preparar la vista previa de migración.'
      );
    } finally {
      setPreparing(false);
    }
  };

  const allSixValidated = Boolean(
    summary &&
      !summary.executed &&
      summary.errors === 0 &&
      summary.prepared === 6 &&
      summary.items.length === 6 &&
      summary.items.every((item) => item.status === 'prepared')
  );

  const handleExecuteMigration = async () => {
    if (!confirmedExecution || !allSixValidated) return;
    setError('');
    setMigrating(true);
    try {
      const result = await executeCatalogMigrationToFirestore(token);
      setSummary(result);
      setConfirmedExecution(false);
      if (result.migrated > 0 && onMigrationCompleted) {
        await onMigrationCompleted();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al ejecutar la migración en Firestore.'
      );
    } finally {
      setMigrating(false);
    }
  };

  return (
    <section
      aria-label="Herramienta de migración de catálogo a Firestore"
      className="rounded-2xl bg-white border border-[#87515D]/35 p-6 sm:p-7 space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#87515D]">
            <Database className="w-4 h-4 shrink-0" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Etapa 2 · Catálogo histórico
            </span>
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#432D2B]">
            Migración controlada de productos a Firestore
          </h2>
          <p className="text-sm text-[#6D4C48] max-w-3xl">
            Lee los 6 pasteles desde <span className="font-mono text-xs">data/dulcette-db.json</span>,
            conserva sus IDs originales, genera <span className="font-mono text-xs">sizePrices</span>,
            convierte <span className="font-mono text-xs">createdAt</span> a{' '}
            <span className="font-mono text-xs">Timestamp</span> y agrega{' '}
            <span className="font-mono text-xs">isHistorical: true</span> con tu UID. Antes de escribir
            comprueba cada documento en Firestore y nunca sobrescribe registros existentes. No migra
            pedidos ni ventas.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de migración"
          className="p-2 rounded-lg text-[#6D4C48] hover:text-[#87515D] hover:bg-[#F7E4E8]/50 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEE2E2]/60 border border-[#FCA5A5] text-sm text-[#991B1B] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {diagnosticError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEE2E2]/60 border border-[#FCA5A5] text-sm text-[#991B1B] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{diagnosticError}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#FFF9F5] border border-[#EBC5CF]">
        <div className="text-xs text-[#6D4C48] space-y-1">
          <p>
            Fuente local protegida: <span className="font-mono text-[#432D2B]">data/dulcette-db.json</span>{' '}
            (solo lectura). Modo activo de tienda: <span className="font-mono text-[#432D2B]">local</span>.
          </p>
          <p>
            Paso 1: prepara y valida los 6 productos. Paso 2: confirma manualmente si deseas escribir los faltantes en Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCheckPermissions}
            disabled={checkingPermissions || preparing || migrating}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#D8B9A5] bg-white text-[#432D2B] text-xs font-semibold hover:border-[#87515D] hover:text-[#87515D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{checkingPermissions ? 'Comprobando...' : 'Comprobar permisos (solo lectura)'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrepare}
            disabled={preparing || migrating || checkingPermissions}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#87515D] bg-white text-[#87515D] text-xs font-semibold hover:bg-[#F7E4E8]/60 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>{preparing ? 'Preparando...' : 'Preparar vista previa'}</span>
          </button>
        </div>
      </div>

      {diagnostic && (
        <div className="rounded-xl border border-[#D8B9A5] bg-[#FFF9F5]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-[#432D2B]">
                Diagnóstico de permisos en servidor (solo lectura · getDocFromServer)
              </p>
              <p className="text-[#6D4C48]">
                Sesión: <strong className="text-[#432D2B]">{diagnostic.adminEmail || '(sin correo)'}</strong> · UID:{' '}
                <span className="font-mono text-[#432D2B]">{diagnostic.adminUid}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                  diagnostic.adminDocReadable
                    ? 'bg-[#DCFCE7]/80 border-[#86EFAC] text-[#166534]'
                    : 'bg-[#FEE2E2]/80 border-[#FCA5A5] text-[#991B1B]'
                }`}
              >
                /admins/&#123;uid&#125;: {diagnostic.adminDocReadable ? 'Legible' : 'Falló / Ausente'}
              </span>
              <span
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                  diagnostic.migratedProductExists
                    ? 'bg-[#DCFCE7]/80 border-[#86EFAC] text-[#166534]'
                    : 'bg-[#FEE2E2]/80 border-[#FCA5A5] text-[#991B1B]'
                }`}
              >
                cake-gran-ceremonia: {diagnostic.migratedProductExists ? 'Existe' : 'No encontrado'}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#EBC5CF] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FFF9F5] border-b border-[#EBC5CF] text-[#6D4C48]">
                    <th className="py-2 px-3 font-medium">#</th>
                    <th className="py-2 px-3 font-medium">Ruta en Firestore</th>
                    <th className="py-2 px-3 font-medium">Lectura</th>
                    <th className="py-2 px-3 font-medium">Existencia</th>
                    <th className="py-2 px-3 font-medium">error.code</th>
                    <th className="py-2 px-3 font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBC5CF]/60">
                  {diagnostic.checks.map((item) => (
                    <tr key={item.path} className="hover:bg-[#F7E4E8]/15">
                      <td className="py-2 px-3 tabular-nums text-[#6D4C48]">{item.order}</td>
                      <td className="py-2 px-3">
                        <span className="font-mono text-[#432D2B] block">{item.path}</span>
                        <span className="text-[11px] text-[#6D4C48]">{item.label}</span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                            item.ok
                              ? 'bg-[#DCFCE7]/80 border-[#86EFAC] text-[#166534]'
                              : 'bg-[#FEE2E2]/80 border-[#FCA5A5] text-[#991B1B]'
                          }`}
                        >
                          {item.ok ? 'Permitida' : 'Error'}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-[#432D2B]">
                        {item.ok ? (item.exists ? 'Existe' : 'No existe') : '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#991B1B] whitespace-nowrap">
                        {item.errorCode || '—'}
                      </td>
                      <td className="py-2 px-3 text-[#6D4C48] max-w-sm">
                        {item.errorMessage || item.details || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {summary && (
        <div className="space-y-5">
          {/* Summary Counters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#EBC5CF]">
              <p className="text-xs text-[#6D4C48]">Preparados</p>
              <p className="mt-1 text-2xl font-semibold text-[#432D2B] tabular-nums">
                {summary.prepared}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#86EFAC]">
              <div className="flex items-center justify-between text-xs text-[#166534]">
                <span>Migrados</span>
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <p className="mt-1 text-2xl font-semibold text-[#166534] tabular-nums">
                {summary.migrated}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#FCD34D]">
              <div className="flex items-center justify-between text-xs text-[#92400E]">
                <span>Omitidos</span>
                <SkipForward className="w-3.5 h-3.5" />
              </div>
              <p className="mt-1 text-2xl font-semibold text-[#92400E] tabular-nums">
                {summary.skipped}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#FCA5A5]">
              <div className="flex items-center justify-between text-xs text-[#991B1B]">
                <span>Errores</span>
                <AlertCircle className="w-3.5 h-3.5" />
              </div>
              <p className="mt-1 text-2xl font-semibold text-[#991B1B] tabular-nums">
                {summary.errors}
              </p>
            </div>
          </div>

          <div className="text-xs text-[#6D4C48] flex flex-wrap gap-x-6 gap-y-1">
            <span>
              Administrador: <strong className="text-[#432D2B]">{summary.adminEmail}</strong>
            </span>
            <span>
              migratedByUid: <span className="font-mono text-[#432D2B]">{summary.adminUid}</span>
            </span>
            <span>
              Estado:{' '}
              <strong className="text-[#432D2B]">
                {summary.executed ? 'Migración ejecutada' : 'Vista previa lista (sin escrituras)'}
              </strong>
            </span>
          </div>

          {/* Per-product Results Table */}
          <div className="rounded-xl border border-[#EBC5CF] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FFF9F5] border-b border-[#EBC5CF] text-[#6D4C48]">
                    <th className="py-2.5 px-3.5 font-medium">ID original</th>
                    <th className="py-2.5 px-3.5 font-medium">Pastel</th>
                    <th className="py-2.5 px-3.5 font-medium">sizePrices</th>
                    <th className="py-2.5 px-3.5 font-medium">createdAt (Timestamp)</th>
                    <th className="py-2.5 px-3.5 font-medium">Estado</th>
                    <th className="py-2.5 px-3.5 font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBC5CF]/60">
                  {summary.items.map((item) => {
                    const badge = getStatusLabel(item.status);
                    return (
                      <tr key={item.id} className="hover:bg-[#F7E4E8]/15">
                        <td className="py-2.5 px-3.5 font-mono text-[#432D2B] whitespace-nowrap">
                          {item.id}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <span className="font-medium text-[#432D2B] block">{item.name}</span>
                          <span className="text-[11px] text-[#6D4C48]">
                            {item.category} · isHistorical: true
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 tabular-nums text-[#432D2B]">
                          {Object.keys(item.sizePrices).length > 0 ? (
                            <div className="space-y-0.5">
                              {Object.entries(item.sizePrices).map(([label, price]) => (
                                <div key={label}>
                                  {label}: <span className="font-semibold">{formatCurrency(price)}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#6D4C48] whitespace-nowrap">
                          {item.createdAtIso || '—'}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${badge.className}`}
                          >
                            {badge.text}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-[#6D4C48] max-w-xs">{item.message}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {!summary.executed && !allSixValidated && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEE2E2]/60 border border-[#FCA5A5] text-xs text-[#991B1B] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                La migración permanecerá bloqueada hasta que los 6 productos de{' '}
                <span className="font-mono">data/dulcette-db.json</span> pasen todas las validaciones
                sin errores (preparados válidos: {summary.prepared}/6, errores: {summary.errors}).
              </span>
            </div>
          )}

          {/* Explicit Confirmation Gate */}
          <div className="p-4 rounded-xl bg-[#FFF9F5] border border-[#D8B9A5] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <label className="inline-flex items-start gap-2.5 text-xs text-[#432D2B] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedExecution}
                onChange={(e) => setConfirmedExecution(e.target.checked)}
                disabled={migrating || !allSixValidated}
                className="mt-0.5 accent-[#87515D]"
              />
              <span>
                Confirmo migrar únicamente estos {summary.prepared} productos a{' '}
                <span className="font-mono">/products/&#123;id&#125;</span> en Firestore, verificando
                previamente cada ID mediante transacción para omitir existentes sin sobrescribir ni
                migrar pedidos o ventas.
              </span>
            </label>

            <button
              type="button"
              onClick={handleExecuteMigration}
              disabled={!confirmedExecution || migrating || !allSixValidated}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#87515D] text-[#FFF9F5] text-xs font-semibold hover:bg-[#6D4C48] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{migrating ? 'Migrando...' : 'Ejecutar migración a Firestore'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
