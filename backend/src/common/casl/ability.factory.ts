import { Injectable } from '@nestjs/common';
import type { PureAbility } from '@casl/ability';
import { createAbilityFactory, createAccessibleByFactory } from '@casl/prisma/runtime';
import { PERMISSION_SUBJECTS, parsePermission, type BrandRole, type UserKind } from '@velvet/shared';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import type { AuthUser } from '../types/auth-user.js';

type PrismaQuery = Record<string, unknown>;

export type AppAbility = PureAbility<[string, string], PrismaQuery>;

export interface RawRule {
  action: string;
  subject: string;
  conditions?: Record<string, unknown>;
  fields?: string[];
  inverted?: boolean;
}

export interface ResolvedAccess {
  permissions: string[];
  adminRoles: string[];
}

interface RoleRules {
  roleId: string;
  key: string;
  version: number;
  permissions: string[];
  rules: RawRule[];
}

const createAppAbility = createAbilityFactory<string, PrismaQuery>();
const accessibleByFactory = createAccessibleByFactory<Record<string, Record<string, unknown>>, PrismaQuery>();

const ROLE_TTL = 600;
const USER_TTL = 120;

@Injectable()
export class AbilityFactory {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async invalidate(): Promise<void> {
    await this.cache.bumpVersion('rbac');
  }

  async resolve(subject: { userId: string; kind: UserKind; brandRole?: BrandRole | null }): Promise<ResolvedAccess> {
    const v = await this.cache.version('rbac');
    return this.cache.wrap(`rbac:user:${subject.userId}:${subject.kind}:${subject.brandRole ?? '-'}:v${v}`, USER_TTL, async () => {
      const roles = await this.rolesFor(subject, v);
      const permissions = [...new Set(roles.flatMap((r) => r.permissions))].sort();
      const adminRoles = subject.kind === 'admin' ? roles.map((r) => r.key) : [];
      return { permissions, adminRoles };
    });
  }

  async scopeToBrand(permissions: string[], userId: string, brandId?: string): Promise<string[]> {
    if (!brandId) return permissions;
    const allowed = await this.cache.wrap<string[] | null>(`agency-grant:${brandId}:${userId}`, 60, async () => {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      const grant = await this.prisma.brandAgencyGrant.findFirst({
        where: { brandId, revokedAt: null, OR: [{ userId }, ...(user?.email ? [{ email: user.email.toLowerCase() }] : [])] },
        select: { permissions: true },
      });
      return grant ? grant.permissions : null;
    });
    if (!allowed) return permissions;
    const set = new Set(allowed);
    return permissions.filter((p) => set.has(p));
  }

  async forUser(user: AuthUser): Promise<AppAbility> {
    const v = await this.cache.version('rbac');
    const rules: RawRule[] = [];
    if (user.kind === 'creator') {
      rules.push(...this.creatorRules(user));
    } else {
      const roles = await this.rolesFor({ userId: user.userId, kind: user.kind, brandRole: user.brandRole }, v);
      for (const role of roles) {
        for (const rule of role.rules) {
          const interpolated = this.interpolate(rule, user);
          if (interpolated) rules.push(interpolated);
        }
      }
    }
    return createAppAbility(rules as never) as AppAbility;
  }

  accessibleWhere(ability: AppAbility, action: string, subject: string): Record<string, unknown> {
    const byModel = accessibleByFactory(ability, action) as unknown as Record<string, Record<string, unknown>>;
    return byModel[subject] ?? {};
  }

  private async rolesFor(subject: { userId: string; kind: UserKind; brandRole?: BrandRole | null }, v: number): Promise<RoleRules[]> {
    let roleRefs: { id: string; version: number }[] = [];
    if (subject.kind === 'admin') {
      const rows = await this.prisma.userRole.findMany({
        where: { userId: subject.userId, role: { scope: 'admin', deletedAt: null } },
        select: { role: { select: { id: true, version: true } } },
      });
      roleRefs = rows.map((r) => r.role);
    } else if (subject.kind === 'brand_member' && subject.brandRole) {
      const role = await this.prisma.role.findUnique({
        where: { scope_key: { scope: 'brand', key: subject.brandRole } },
        select: { id: true, version: true },
      });
      if (role) roleRefs = [role];
    }
    return Promise.all(roleRefs.map((r) => this.roleRules(r.id, r.version, v)));
  }

  private roleRules(roleId: string, version: number, rbacVersion: number): Promise<RoleRules> {
    return this.cache.wrap(`rbac:role:${roleId}:v${version}:${rbacVersion}`, ROLE_TTL, async () => {
      const role = await this.prisma.role.findUniqueOrThrow({
        where: { id: roleId },
        select: { id: true, key: true, version: true, permissions: true },
      });
      const rules: RawRule[] = role.permissions.map((p) => {
        const { resource, action } = parsePermission(p.permissionKey);
        return {
          action,
          subject: PERMISSION_SUBJECTS[resource] ?? resource,
          conditions: (p.conditions as Record<string, unknown> | null) ?? undefined,
          fields: p.fields.length ? p.fields : undefined,
          inverted: p.inverted || undefined,
        };
      });
      return {
        roleId: role.id,
        key: role.key,
        version: role.version,
        permissions: role.permissions.filter((p) => !p.inverted).map((p) => p.permissionKey),
        rules,
      };
    });
  }

  private creatorRules(user: AuthUser): RawRule[] {
    if (!user.creatorId) return [];
    const own = { creatorId: user.creatorId };
    return [
      { action: 'read', subject: 'Campaign', conditions: { status: 'live' } },
      { action: 'read', subject: 'Creator', conditions: { id: user.creatorId } },
      { action: 'update', subject: 'Creator', conditions: { id: user.creatorId } },
      { action: 'read', subject: 'Application', conditions: own },
      { action: 'create', subject: 'Application', conditions: own },
      { action: 'update', subject: 'Application', conditions: own },
      { action: 'read', subject: 'Payout', conditions: own },
      { action: 'read', subject: 'Invoice', conditions: own },
      { action: 'create', subject: 'Invoice', conditions: own },
      { action: 'read', subject: 'PortfolioItem', conditions: own },
      { action: 'create', subject: 'PortfolioItem', conditions: own },
      { action: 'update', subject: 'PortfolioItem', conditions: own },
      { action: 'delete', subject: 'PortfolioItem', conditions: own },
      { action: 'read', subject: 'KycDocument', conditions: own },
      { action: 'read', subject: 'SocialAccount', conditions: own },
    ];
  }

  private interpolate(rule: RawRule, user: AuthUser): RawRule | null {
    if (!rule.conditions) return rule;
    let missing = false;
    const ctx: Record<string, string | undefined> = {
      'user.userId': user.userId,
      'user.id': user.userId,
      'user.brandId': user.brandId,
      'user.creatorId': user.creatorId,
    };
    const walk = (value: unknown): unknown => {
      if (typeof value === 'string') {
        const m = /^\$\{([\w.]+)\}$/.exec(value);
        if (!m) return value;
        const resolved = ctx[m[1]!];
        if (resolved === undefined) missing = true;
        return resolved;
      }
      if (Array.isArray(value)) return value.map(walk);
      if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, walk(v)]));
      }
      return value;
    };
    const conditions = walk(rule.conditions) as Record<string, unknown>;
    return missing ? null : { ...rule, conditions };
  }
}
