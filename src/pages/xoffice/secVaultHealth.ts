/**
 * [Aegis SecVault — Scientific Password Health, Expiration & Recommendation Engine]
 * Pure deterministic analyzer:
 * - Password rotation expiry countdown (expired / expiring soon <=14d / healthy)
 * - Entropy weakness detection (<60 bits)
 * - Cross-system password reuse detection
 * - Overall 0-100 Security Health Score + actionable recommendations
 */

import { estimatePasswordEntropyBits, resolveEffectivePassword, type KeyVaultEntry } from './keyVaultCrypto';

export type ExpiryStatus = 'none' | 'healthy' | 'expiring' | 'expired';

export interface EntryHealthStatus {
  entropyBits: number;
  entropyLabel: 'Yếu' | 'Trung bình' | 'Mạnh' | 'Siêu mạnh';
  isWeak: boolean;
  isReused: boolean;
  reusedCount: number;
  expiryStatus: ExpiryStatus;
  daysUntilExpiry: number | null;
  warnings: string[];
}

export interface VaultHealthSummary {
  score: number;
  totalEntries: number;
  weakCount: number;
  reusedCount: number;
  expiredCount: number;
  expiringSoonCount: number;
  recommendations: string[];
  byId: Record<string, EntryHealthStatus>;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function analyzeVaultHealth(entries: KeyVaultEntry[], nowMs = Date.now()): VaultHealthSummary {
  const pwdFrequency = new Map<string, number>();
  for (const e of entries) {
    // Only count standalone (non-SSO-inherited) passwords for reuse detection!
    if (e.parentEntryId || !e.password) continue;
    pwdFrequency.set(e.password, (pwdFrequency.get(e.password) || 0) + 1);
  }

  const byId: Record<string, EntryHealthStatus> = {};
  let weakCount = 0;
  let reusedCount = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;

  for (const e of entries) {
    const { password: effPwd, inheritedFrom } = resolveEffectivePassword(e, entries);
    const { bits, label } = estimatePasswordEntropyBits(effPwd);
    const isWeak = bits < 60;
    const freq = e.parentEntryId ? 1 : pwdFrequency.get(effPwd) || 1;
    const isReused = !e.parentEntryId && Boolean(effPwd) && freq > 1;

    const sourceForRotation = inheritedFrom || e;
    const rotationDays = typeof sourceForRotation.rotationDays === 'number' ? sourceForRotation.rotationDays : 90;
    const lastChanged = sourceForRotation.lastPasswordChangedAt || sourceForRotation.updatedAt || nowMs;
    let expiryStatus: ExpiryStatus = 'none';
    let daysUntilExpiry: number | null = null;

    if (rotationDays > 0) {
      const elapsedDays = Math.floor((nowMs - lastChanged) / MS_PER_DAY);
      daysUntilExpiry = rotationDays - elapsedDays;
      if (daysUntilExpiry <= 0) {
        expiryStatus = 'expired';
        expiredCount++;
      } else if (daysUntilExpiry <= 14) {
        expiryStatus = 'expiring';
        expiringSoonCount++;
      } else {
        expiryStatus = 'healthy';
      }
    }

    if (isWeak) weakCount++;
    if (isReused) reusedCount++;

    const warnings: string[] = [];
    if (expiryStatus === 'expired') {
      warnings.push(`Quá hạn đổi mật khẩu ${Math.abs(daysUntilExpiry || 0)} ngày`);
    } else if (expiryStatus === 'expiring') {
      warnings.push(`Sắp hết hạn sau ${daysUntilExpiry} ngày`);
    }
    if (isWeak) {
      warnings.push(`Độ mạnh thấp (${bits} bits) — nên sinh mật khẩu ≥ 16 ký tự`);
    }
    if (isReused) {
      warnings.push(`Đang dùng trùng mật khẩu trên ${freq} hệ thống`);
    }

    byId[e.id] = {
      entropyBits: bits,
      entropyLabel: label,
      isWeak,
      isReused,
      reusedCount: freq,
      expiryStatus,
      daysUntilExpiry,
      warnings,
    };
  }

  // Compute weighted 0..100 security score
  let score = 100;
  if (entries.length > 0) {
    const penalty =
      (weakCount / entries.length) * 38 +
      (reusedCount / entries.length) * 32 +
      (expiredCount / entries.length) * 22 +
      (expiringSoonCount / entries.length) * 8;
    score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  }

  const recommendations: string[] = [];
  if (expiredCount > 0) {
    recommendations.push(`Đổi ngay ${expiredCount} mật khẩu đã quá hạn chu kỳ bảo mật.`);
  }
  if (reusedCount > 0) {
    recommendations.push(`Tách riêng ${reusedCount} tài khoản đang dùng trùng mật khẩu để tránh lây lan sự cố.`);
  }
  if (weakCount > 0) {
    recommendations.push(`Nâng cấp ${weakCount} mật khẩu yếu (< 60 bits) bằng bộ sinh ngẫu nhiên ≥ 20 ký tự.`);
  }
  if (expiringSoonCount > 0) {
    recommendations.push(`Chuẩn bị xoay vòng ${expiringSoonCount} mật khẩu sắp đến hạn trong 14 ngày tới.`);
  }
  if (recommendations.length === 0 && entries.length > 0) {
    recommendations.push('Tuyệt vời! Toàn bộ hệ thống trong SecVault đang đạt chuẩn an toàn tối ưu.');
  }

  return {
    score,
    totalEntries: entries.length,
    weakCount,
    reusedCount,
    expiredCount,
    expiringSoonCount,
    recommendations,
    byId,
  };
}
