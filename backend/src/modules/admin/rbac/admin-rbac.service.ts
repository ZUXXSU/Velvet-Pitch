import type { Prisma } from '../../../generated/prisma/client.js';
import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { PERMISSIONS, type PermissionKey } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { MailService } from '../../../infra/cloud/mail/mail.service.js';
import { ConfigService } from '../../../config/config.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import type { RoleCreate, RolePatch, StaffInvite, StaffPatch, StaffQuery } from '../admin.schemas.js';
import { ADMIN_MAIL_TEMPLATES, STAFF_INVITE_TTL_DAYS } from '../admin.constants.js';
import { pageMeta, toIso } from '../admin.mappers.js';

type UserWhere = Prisma.UserWhereInput;

const SUPER_ADMIN = 'super_admin';
const ADMIN_PERMISSION_KEYS = new Set<string>(PERMISSIONS.filter((p) => p.scopes.includes('admin')).map((p) => p.key));

const ROLE_SELECT = {
  id: true,
  key: true,
  name: true,
  description: true,
  isSystem: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  permissions: { select: { permissionKey: true } },
  _count: { select: { userRoles: true } },
} as const;

@Injectable()
export class AdminRbacService {
  private readonly logger = new Logger(AdminRbacService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}


  listPermissions() {
    return {
      data: PERMISSIONS.filter((p) => p.scopes.includes('admin')).map((p) => ({
        key: p.key,
        resource: p.resource,
        action: p.action,
        label: p.label,
        description: p.description,
        sensitive: p.sensitive,
      })),
    };
  }


  async listRoles() {
    const roles = await this.prisma.role.findMany({
      where: { scope: 'admin', deletedAt: null },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      select: ROLE_SELECT,
    });
    return { data: roles.map((r) => this.toRole(r)) };
  }

  async createRole(body: RoleCreate, actor: AuthUser, ip?: string) {
    const keys = this.validateGrant(body.permissions, actor);
    const key = body.key ?? slugify(body.name);
    const exists = await this.prisma.role.findUnique({ where: { scope_key: { scope: 'admin', key } }, select: { id: true, deletedAt: true } });
    if (exists && !exists.deletedAt) throw new AppError('ROLE_EXISTS', `A role with key "${key}" already exists`, 409);

    const role = await this.prisma.$transaction(async (tx) => {
      if (exists?.deletedAt) await tx.role.delete({ where: { id: exists.id } });
      const r = await tx.role.create({
        data: { scope: 'admin', key, name: body.name, description: body.description ?? null, isSystem: false, createdById: actor.userId },
      });
      if (keys.length) await tx.rolePermission.createMany({ data: keys.map((permissionKey) => ({ roleId: r.id, permissionKey })) });
      return tx.role.findUniqueOrThrow({ where: { id: r.id }, select: ROLE_SELECT });
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'role.create',
      entityType: 'role',
      entityId: role.id,
      after: { key, name: body.name, permissions: keys },
      ip,
    });
    return this.toRole(role);
  }

  async updateRole(id: string, body: RolePatch, actor: AuthUser, ip?: string) {
    const role = await this.prisma.role.findFirst({ where: { id, scope: 'admin', deletedAt: null }, select: ROLE_SELECT });
    if (!role) throw new AppError('NOT_FOUND', 'Role not found', 404);
    const beforeKeys = role.permissions.map((p) => p.permissionKey);
    let nextKeys: string[] | undefined;
    if (body.permissions) {
      if (role.key === SUPER_ADMIN) throw new AppError('SYSTEM_ROLE_LOCKED', 'super_admin permissions cannot be edited', 409);
      nextKeys = this.validateGrant(body.permissions, actor, beforeKeys);
    }
    const permsChanged = !!nextKeys && !sameSet(nextKeys, beforeKeys);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (permsChanged && nextKeys) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        if (nextKeys.length) await tx.rolePermission.createMany({ data: nextKeys.map((permissionKey) => ({ roleId: id, permissionKey })) });
      }
      return tx.role.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(permsChanged ? { version: { increment: 1 } } : {}),
        },
        select: ROLE_SELECT,
      });
    });
    await this.audit.record({
      actorId: actor.userId,
      action: 'role.update',
      entityType: 'role',
      entityId: id,
      before: { name: role.name, description: role.description, permissions: beforeKeys, version: role.version },
      after: { name: updated.name, description: updated.description, permissions: nextKeys ?? beforeKeys, version: updated.version },
      ip,
    });
    return this.toRole(updated);
  }

  async deleteRole(id: string, actor: AuthUser, ip?: string) {
    const role = await this.prisma.role.findFirst({ where: { id, scope: 'admin', deletedAt: null }, select: ROLE_SELECT });
    if (!role) throw new AppError('NOT_FOUND', 'Role not found', 404);
    if (role.isSystem) throw new AppError('SYSTEM_ROLE', 'System roles cannot be deleted', 409);
    if (role._count.userRoles > 0) {
      throw new AppError('ROLE_IN_USE', `Role is assigned to ${role._count.userRoles} staff member(s); unassign first`, 409, {
        assigned: role._count.userRoles,
      });
    }
    await this.prisma.role.update({ where: { id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    await this.audit.record({
      actorId: actor.userId,
      action: 'role.delete',
      entityType: 'role',
      entityId: id,
      before: { key: role.key, name: role.name, permissions: role.permissions.map((p) => p.permissionKey) },
      ip,
    });
    return { ok: true };
  }


  async listStaff(q: StaffQuery) {
    const and: UserWhere[] = [{ kind: 'admin' }, { deletedAt: null }];
    if (!q.includeDisabled) and.push({ status: { in: ['active', 'pending'] } });
    if (q.q) and.push({ OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q.toLowerCase() } }] });
    if (q.roleId) and.push({ userRoles: { some: { roleId: q.roleId } } });
    const where: UserWhere = { AND: and };
    const [rows, total, pendingInvites] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          avatarUrl: true,
          mfaEnabled: true,
          lastLoginAt: true,
          lastActiveAt: true,
          createdAt: true,
          staffProfile: { select: { title: true, department: true, disabledAt: true, mfaRequired: true } },
          userRoles: { select: { role: { select: { id: true, key: true, name: true, deletedAt: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
      this.prisma.staffInvite.findMany({
        where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, email: true, userId: true, createdAt: true, expiresAt: true },
      }),
    ]);
    const inviteByUser = new Map(pendingInvites.filter((i) => i.userId).map((i) => [i.userId as string, i]));
    return {
      data: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email ?? '',
        avatarUrl: u.avatarUrl ?? undefined,
        status: u.staffProfile?.disabledAt ? 'disabled' : u.status,
        title: u.staffProfile?.title ?? undefined,
        department: u.staffProfile?.department ?? undefined,
        mfaEnabled: u.mfaEnabled,
        mfaRequired: u.staffProfile?.mfaRequired ?? true,
        roles: u.userRoles.filter((ur) => !ur.role.deletedAt).map((ur) => ({ id: ur.role.id, key: ur.role.key, name: ur.role.name })),
        invitePending: inviteByUser.has(u.id),
        inviteExpiresAt: toIso(inviteByUser.get(u.id)?.expiresAt),
        lastLoginAt: toIso(u.lastLoginAt),
        lastActiveAt: toIso(u.lastActiveAt),
        createdAt: u.createdAt.toISOString(),
      })),
      meta: pageMeta(q.page, q.pageSize, total),
    };
  }

  async inviteStaff(body: StaffInvite, actor: AuthUser, ip?: string) {
    const email = body.email.toLowerCase();
    this.assertStaffDomain(email);
    const roles = await this.loadAssignableRoles(body.roleIds, actor);

    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true, kind: true, status: true, name: true } });
    if (existing && existing.kind !== 'admin') {
      throw new AppError('EMAIL_IN_USE', 'This email belongs to a non-staff account', 409);
    }
    if (existing && existing.status === 'active') {
      throw new AppError('STAFF_EXISTS', 'This person is already an active staff member', 409, { userId: existing.id });
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + STAFF_INVITE_TTL_DAYS * 86_400_000);
    const name = body.name ?? existing?.name ?? email.split('@')[0]!;

    const userId = await this.prisma.$transaction(async (tx) => {
      const user = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { name, status: 'pending', deletedAt: null }, select: { id: true } })
        : await tx.user.create({ data: { kind: 'admin', status: 'pending', name, email }, select: { id: true } });
      await tx.staffProfile.upsert({
        where: { userId: user.id },
        update: { title: body.title ?? undefined, department: body.department ?? undefined, mfaRequired: true, disabledAt: null, invitedById: actor.userId },
        create: { userId: user.id, title: body.title ?? null, department: body.department ?? null, mfaRequired: true, invitedById: actor.userId },
      });
      await tx.userRole.deleteMany({ where: { userId: user.id } });
      await tx.userRole.createMany({ data: roles.map((r) => ({ userId: user.id, roleId: r.id, grantedById: actor.userId })) });
      await tx.staffInvite.updateMany({ where: { email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.staffInvite.create({
        data: { email, name, roleIds: roles.map((r) => r.id), tokenHash, invitedById: actor.userId, userId: user.id, expiresAt },
      });
      return user.id;
    });

    const inviter = await this.prisma.user.findUnique({ where: { id: actor.userId }, select: { name: true } });
    const base = String(this.config.get('PUBLIC_ADMIN_URL')).replace(/\/$/, '');
    try {
      await this.mail.send({
        to: email,
        template: ADMIN_MAIL_TEMPLATES.staffInvite,
        data: {
          name,
          inviterName: inviter?.name ?? 'A Velvet Pitch admin',
          roles: roles.map((r) => r.name).join(', '),
          setupUrl: `${base}/accept-invite/?token=${encodeURIComponent(token)}`,
        },
      });
    } catch (err) {
      this.logger.error({ err }, 'Failed to send staff invite email');
    }
    await this.audit.record({
      actorId: actor.userId,
      action: 'staff.invite',
      entityType: 'user',
      entityId: userId,
      after: { email, roles: roles.map((r) => r.key), expiresAt: expiresAt.toISOString() },
      ip,
    });
    return { id: userId, email, name, roles: roles.map((r) => ({ id: r.id, key: r.key, name: r.name })), inviteExpiresAt: expiresAt.toISOString() };
  }

  async patchStaff(id: string, body: StaffPatch, actor: AuthUser, ip?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, kind: 'admin', deletedAt: null },
      select: { id: true, status: true, userRoles: { select: { roleId: true, role: { select: { key: true } } } } },
    });
    if (!user) throw new AppError('NOT_FOUND', 'Staff member not found', 404);
    if (id === actor.userId && (body.roleIds !== undefined || body.disabled)) {
      throw new AppError('SELF_MODIFY', 'You cannot change your own roles or disable yourself', 403);
    }
    const beforeRoleIds = user.userRoles.map((r) => r.roleId);
    const beforeKeys = user.userRoles.map((r) => r.role.key);
    const roles = body.roleIds ? await this.loadAssignableRoles(body.roleIds, actor) : undefined;

    if ((roles && beforeKeys.includes(SUPER_ADMIN) && !roles.some((r) => r.key === SUPER_ADMIN)) || (body.disabled && beforeKeys.includes(SUPER_ADMIN))) {
      const others = await this.prisma.userRole.count({
        where: { role: { key: SUPER_ADMIN, scope: 'admin' }, userId: { not: id }, user: { status: 'active', deletedAt: null } },
      });
      if (others === 0) throw new AppError('LAST_SUPER_ADMIN', 'At least one active super_admin must remain', 409);
    }

    await this.prisma.$transaction(async (tx) => {
      if (roles) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        if (roles.length) await tx.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id, grantedById: actor.userId })) });
      }
      const profile = {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.department !== undefined ? { department: body.department } : {}),
        ...(body.disabled !== undefined ? { disabledAt: body.disabled ? new Date() : null } : {}),
      };
      if (Object.keys(profile).length) {
        await tx.staffProfile.upsert({ where: { userId: id }, update: profile, create: { userId: id, ...profile } });
      }
      if (body.disabled !== undefined) {
        await tx.user.update({ where: { id }, data: { status: body.disabled ? 'suspended' : 'active' } });
      }
      if (roles || body.disabled) {
        await tx.authSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: body.disabled ? 'staff_disabled' : 'roles_changed' },
        });
      }
    });

    await this.audit.record({
      actorId: actor.userId,
      action: body.disabled ? 'staff.disable' : 'staff.update',
      entityType: 'user',
      entityId: id,
      before: { roleIds: beforeRoleIds, status: user.status },
      after: { roleIds: roles?.map((r) => r.id) ?? beforeRoleIds, disabled: body.disabled, title: body.title, department: body.department },
      ip,
    });
    const staff = await this.getStaff(id);
    if (!staff) throw new AppError('NOT_FOUND', 'Staff member not found', 404);
    return staff;
  }

  private async getStaff(id: string) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        avatarUrl: true,
        mfaEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        staffProfile: { select: { title: true, department: true, disabledAt: true, mfaRequired: true } },
        userRoles: { select: { role: { select: { id: true, key: true, name: true, deletedAt: true } } } },
      },
    });
    if (!u) return null;
    return {
      id: u.id,
      name: u.name,
      email: u.email ?? '',
      avatarUrl: u.avatarUrl ?? undefined,
      status: u.staffProfile?.disabledAt ? 'disabled' : u.status,
      title: u.staffProfile?.title ?? undefined,
      department: u.staffProfile?.department ?? undefined,
      mfaEnabled: u.mfaEnabled,
      mfaRequired: u.staffProfile?.mfaRequired ?? true,
      roles: u.userRoles.filter((ur) => !ur.role.deletedAt).map((ur) => ({ id: ur.role.id, key: ur.role.key, name: ur.role.name })),
      lastLoginAt: toIso(u.lastLoginAt),
      createdAt: u.createdAt.toISOString(),
    };
  }


  private isSuperAdmin(actor: AuthUser) {
    return actor.adminRoles.includes(SUPER_ADMIN);
  }

  private validateGrant(keys: readonly PermissionKey[] | string[], actor: AuthUser, alreadyOnRole: string[] = []): string[] {
    const unique = [...new Set(keys as string[])];
    const notAdmin = unique.filter((k) => !ADMIN_PERMISSION_KEYS.has(k));
    if (notAdmin.length) throw new AppError('INVALID_PERMISSION', 'Permissions not valid for admin roles', 422, { keys: notAdmin });
    if (!this.isSuperAdmin(actor)) {
      const held = new Set(actor.permissions);
      const kept = new Set(alreadyOnRole);
      const escalation = unique.filter((k) => !held.has(k) && !kept.has(k));
      if (escalation.length) {
        throw new AppError('PRIVILEGE_ESCALATION', 'You cannot grant permissions you do not hold', 403, { keys: escalation });
      }
    }
    return unique;
  }

  private async loadAssignableRoles(roleIds: string[], actor: AuthUser) {
    const ids = [...new Set(roleIds)];
    const roles = await this.prisma.role.findMany({
      where: { id: { in: ids }, scope: 'admin', deletedAt: null },
      select: { id: true, key: true, name: true, permissions: { select: { permissionKey: true } } },
    });
    if (roles.length !== ids.length) throw new AppError('INVALID_ROLE', 'One or more roles do not exist', 422);
    if (!this.isSuperAdmin(actor)) {
      if (roles.some((r) => r.key === SUPER_ADMIN)) throw new AppError('PRIVILEGE_ESCALATION', 'Only a super_admin can assign super_admin', 403);
      const held = new Set(actor.permissions);
      const escalation = roles.flatMap((r) => r.permissions.map((p) => p.permissionKey)).filter((k) => !held.has(k));
      if (escalation.length) {
        throw new AppError('PRIVILEGE_ESCALATION', 'You cannot assign roles with permissions you do not hold', 403, { keys: [...new Set(escalation)] });
      }
    }
    return roles;
  }

  private assertStaffDomain(email: string) {
    const domains = (process.env['STAFF_EMAIL_DOMAINS'] ?? '')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (!domains.length) return;
    const domain = email.split('@')[1] ?? '';
    if (!domains.includes(domain)) {
      throw new AppError('INVALID_STAFF_DOMAIN', `Staff must use a Google Workspace email (${domains.join(', ')})`, 422);
    }
  }

  private toRole(r: {
    id: string;
    key: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    version: number;
    createdAt: Date;
    updatedAt: Date;
    permissions: { permissionKey: string }[];
    _count: { userRoles: number };
  }) {
    return {
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description ?? undefined,
      isSystem: r.isSystem,
      deletable: !r.isSystem,
      version: r.version,
      permissions: r.permissions.map((p) => p.permissionKey).sort(),
      membersCount: r._count.userRoles,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}

function slugify(name: string) {
  const s = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return /^[a-z]/.test(s) && s.length >= 3 ? s : `role_${s || randomBytes(3).toString('hex')}`;
}

function sameSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((x) => set.has(x));
}
