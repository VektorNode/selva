<script lang="ts">
	import { Button, ConfirmDialog, FilterableDropdown, toast } from '@selvajs/ui';
	import { UserMinus } from '@lucide/svelte';
	import { refreshAll } from '$app/navigation';
	import type { OrgPermission, OrgRole } from '@selvajs/platform';
	import { MEMBER_ASSIGNABLE_PERMISSIONS } from '@selvajs/platform';
	import { removalBlockReason } from '#lib/people/removal-gate.js';
	import { PERMISSION_LABELS, ROLE_TONE, ORG_ROLES } from '#lib/permission-labels.js';

	interface Props {
		orgId: string;
		orgName: string;
		member: { userId: string; role: OrgRole; permissions: OrgPermission[] };
		/** Shown in the removal confirmation. */
		label: string;
		actorUserId: string;
		actorRole: OrgRole | null;
		ownerCount: number;
	}
	let { orgId, orgName, member, label, actorUserId, actorRole, ownerCount }: Props = $props();

	// Mirrors the gates on PATCH/DELETE /api/v1/orgs/{orgId}/members/{userId},
	// which stay the load-bearing check: only an owner changes roles, owners and
	// admins grant a member's permissions.
	const isSelf = $derived(member.userId === actorUserId);
	const isSoleOwner = $derived(member.role === 'owner' && ownerCount === 1);
	const canEditRole = $derived(actorRole === 'owner' && !isSelf && !isSoleOwner);
	const canEditPermissions = $derived(
		(actorRole === 'owner' || actorRole === 'admin') && member.role === 'member'
	);
	const removeBlock = $derived(
		removalBlockReason({ target: member, actorUserId, actorRole, ownerCount })
	);

	let saving = $state(false);
	let removing = $state(false);
	let showRemoveConfirm = $state(false);

	async function patch(body: { role?: OrgRole; permissions?: OrgPermission[] }) {
		saving = true;
		try {
			const res = await fetch(
				`/api/v1/orgs/${orgId}/members/${encodeURIComponent(member.userId)}`,
				{
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				}
			);
			if (res.ok) toast.success('Member updated');
			else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Could not update member');
			}
		} catch {
			toast.error('Could not update member');
		} finally {
			saving = false;
			await refreshAll();
		}
	}

	function togglePermission(p: OrgPermission, checked: boolean) {
		const next = checked
			? Array.from(new Set([...member.permissions, p]))
			: member.permissions.filter((x) => x !== p);
		patch({ permissions: next });
	}

	async function remove() {
		removing = true;
		try {
			const res = await fetch(
				`/api/v1/orgs/${orgId}/members/${encodeURIComponent(member.userId)}`,
				{ method: 'DELETE' }
			);
			if (res.ok) {
				toast.success(`${label} removed from ${orgName}`);
				showRemoveConfirm = false;
				await refreshAll();
			} else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Could not remove member');
			}
		} catch {
			toast.error('Could not remove member');
		} finally {
			removing = false;
		}
	}
</script>

<div class="flex flex-wrap items-center gap-3">
	<span class="text-muted-foreground text-xs">Role</span>
	{#if canEditRole}
		<FilterableDropdown
			aria-label={`Role in ${orgName}`}
			items={ORG_ROLES.map((r) => ({ id: r, label: r }))}
			value={member.role}
			disabled={saving}
			onChange={(v) => {
				if (v !== member.role) patch({ role: v as OrgRole });
			}}
			size="sm"
			class={`w-28 ${ROLE_TONE[member.role]}`}
		/>
	{:else}
		<span
			class={`text-2xs rounded-sm border px-2 py-0.5 font-mono tracking-wide uppercase ${ROLE_TONE[member.role]}`}
			title={isSoleOwner
				? 'Sole owner: promote another member to owner first.'
				: isSelf
					? 'You cannot change your own role.'
					: actorRole !== 'owner'
						? 'Only an owner can change roles.'
						: undefined}
		>
			{member.role}
		</span>
	{/if}
	<Button
		size="sm"
		variant="ghost"
		class="text-destructive hover:text-destructive ml-auto"
		disabled={removing || !!removeBlock}
		title={removeBlock ?? `Remove from ${orgName}`}
		onclick={() => (showRemoveConfirm = true)}
	>
		<UserMinus class="mr-1.5 h-4 w-4" />
		Remove from org
	</Button>
</div>

{#if member.role === 'member'}
	<div class="flex flex-wrap gap-3">
		{#each MEMBER_ASSIGNABLE_PERMISSIONS as p (p)}
			<label
				class={`flex items-center gap-1.5 text-xs ${canEditPermissions ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
			>
				<input
					type="checkbox"
					checked={member.permissions.includes(p)}
					disabled={saving || !canEditPermissions}
					onchange={(e) => togglePermission(p, (e.target as HTMLInputElement).checked)}
				/>
				{PERMISSION_LABELS[p]}
			</label>
		{/each}
	</div>
{:else}
	<p class="text-muted-foreground text-sm">
		Can manage members, projects, definitions and compute for the whole organization.
	</p>
{/if}

<ConfirmDialog
	bind:open={showRemoveConfirm}
	title="Remove from organization?"
	description={`Remove "${label}" from ${orgName}? They lose access to every project in it, and pending invites to their email are revoked. Projects they solely own are left without an owner and can be adopted from Team → Reclaim.`}
	confirmLabel="Remove"
	pendingLabel="Removing…"
	variant="destructive"
	onConfirm={remove}
/>
