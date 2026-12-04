<script lang="ts">
	import { Button, Card, Input, toast, ConfirmDialog, FilterableDropdown } from '@selvajs/ui';
	import { Trash2, Copy, X, Send } from '@lucide/svelte';
	import { refreshAll } from '$app/navigation';
	import type { Invite, OrgPermission, OrgRole } from '@selvajs/platform';
	import { ALL_ORG_PERMISSIONS, MEMBER_ASSIGNABLE_PERMISSIONS } from '@selvajs/platform';
	import { PERMISSION_LABELS, ORG_ROLES } from '#lib/permission-labels.js';

	interface Props {
		orgId: string;
		/** Shown in the form heading when the page spans more than one org. */
		orgName?: string;
		invites: Invite[];
		actorRole: OrgRole | null;
		/** SMTP is set up, so minting an invite also mails the link. */
		mailConfigured: boolean;
		/** False under header-auth: the proxy signs the invitee in, so there is no password to set. */
		inviteeSetsCredentials: boolean;
		/** False when the provider's directory decides who has an account: old invites can only be revoked. */
		allowsInvites?: boolean;
		showForm: boolean;
	}
	let {
		orgId,
		orgName,
		invites,
		actorRole,
		mailConfigured,
		inviteeSetsCredentials,
		allowsInvites = true,
		showForm = $bindable()
	}: Props = $props();

	// Mirrors the invite route's owner-only gate: an admin who could mint an
	// `owner` invite would be able to accept it and then evict the founder.
	const invitableRoles = $derived(
		actorRole === 'owner' ? ORG_ROLES : ORG_ROLES.filter((r) => r !== 'owner')
	);

	const inviteeSetup = $derived(
		inviteeSetsCredentials
			? 'The invitee sets their own credentials when they open it.'
			: 'The invitee opens it while signed in through your identity provider.'
	);

	type InviteDelivery = 'sent' | 'not-configured' | 'failed';
	interface CreatedInvite {
		acceptUrl: string;
		delivery: InviteDelivery;
	}

	let inviteEmail = $state('');
	let inviteRole = $state<OrgRole>('member');
	let invitePermissions = $state<OrgPermission[]>([]);
	let creatingInvite = $state(false);
	let lastInviteLink = $state<string | null>(null);
	let lastInviteEmail = $state('');
	let lastDelivery = $state<InviteDelivery | null>(null);
	let revokingId = $state<string | null>(null);
	let resendingId = $state<string | null>(null);
	let confirmingResend = $state<Invite | null>(null);
	let confirmingRevoke = $state<Invite | null>(null);
	let showResendConfirm = $state(false);
	let showRevokeConfirm = $state(false);

	const pending = $derived(invites.filter((i) => !i.acceptedAt));

	const invitePermissionOptions = $derived<OrgPermission[]>(
		inviteRole === 'member' ? [...MEMBER_ASSIGNABLE_PERMISSIONS] : [...ALL_ORG_PERMISSIONS]
	);

	function toggleInvitePermission(p: OrgPermission, checked: boolean) {
		invitePermissions = checked
			? [...invitePermissions, p]
			: invitePermissions.filter((x) => x !== p);
	}

	async function createInvite() {
		creatingInvite = true;
		try {
			const res = await fetch(`/api/v1/orgs/${orgId}/invites`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					email: inviteEmail,
					orgRole: inviteRole,
					permissions: invitePermissions
				})
			});
			if (res.ok) {
				const { acceptUrl, delivery } = (await res.json()) as CreatedInvite;
				lastInviteLink = acceptUrl;
				lastDelivery = delivery;
				lastInviteEmail = inviteEmail;
				toast.success(
					delivery === 'sent'
						? `Invite sent to ${inviteEmail}`
						: `Invite created for ${inviteEmail}`
				);
				inviteEmail = '';
				inviteRole = 'member';
				invitePermissions = [];
				showForm = false;
				await refreshAll();
			} else {
				const err = await res.json().catch(() => ({ error: 'Unknown error' }));
				toast.error(err.message || err.error || 'Failed to create invite');
			}
		} catch {
			toast.error('Failed to create invite');
		} finally {
			creatingInvite = false;
		}
	}

	// Resend replaces the invite rather than re-reading it: the raw token is
	// never stored, so the server mints a new one and revokes the old row. Any
	// link already sent stops working.
	async function resendInvite(invite: Invite) {
		resendingId = invite.id;
		try {
			const res = await fetch(`/api/v1/orgs/${orgId}/invites/${invite.id}/resend`, {
				method: 'POST'
			});
			if (res.ok) {
				const { acceptUrl, delivery } = (await res.json()) as CreatedInvite;
				lastInviteLink = acceptUrl;
				lastDelivery = delivery;
				lastInviteEmail = invite.email;
				toast.success(
					delivery === 'sent' ? `Invite resent to ${invite.email}` : 'New invite link issued'
				);
				showResendConfirm = false;
				await refreshAll();
			} else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Could not resend invite');
			}
		} catch {
			toast.error('Could not resend invite');
		} finally {
			resendingId = null;
		}
	}

	async function revokeInvite(id: string) {
		revokingId = id;
		try {
			const res = await fetch(`/api/v1/orgs/${orgId}/invites/${id}`, { method: 'DELETE' });
			if (res.ok) {
				toast.success('Invite revoked');
				showRevokeConfirm = false;
				await refreshAll();
			} else {
				toast.error('Failed to revoke invite');
			}
		} catch {
			toast.error('Failed to revoke invite');
		} finally {
			revokingId = null;
		}
	}
</script>

{#if showForm && allowsInvites}
	<Card.Root>
		<Card.Content class="space-y-3 pt-6">
			<div>
				<p class="text-sm font-medium">Invite to {orgName ?? 'organization'}</p>
				<p class="text-muted-foreground text-xs">
					{#if mailConfigured}
						Selva emails the invite link to this address.
						{inviteeSetup}
					{:else}
						You'll get a link to send yourself — set <span class="font-mono">SMTP_HOST</span> to
						have Selva email invites directly. {inviteeSetup}
					{/if}
				</p>
			</div>
			<div class="grid gap-3 sm:grid-cols-2">
				<Input type="email" placeholder="Email" bind:value={inviteEmail} />
				<FilterableDropdown
					items={invitableRoles.map((r) => ({ id: r, label: r }))}
					value={inviteRole}
					onChange={(v) => (inviteRole = v as OrgRole)}
				/>
			</div>
			<div>
				<p class="mb-2 text-xs font-medium">Permissions</p>
				{#if inviteRole !== 'member'}
					<p class="text-muted-foreground mb-2 text-xs">
						{inviteRole === 'owner' ? 'Owners' : 'Admins'} automatically receive all organization permissions.
						Pick <span class="font-mono">member</span> to grant a custom subset.
					</p>
				{/if}
				<div class="flex flex-wrap gap-3">
					{#each invitePermissionOptions as p (p)}
						{@const roleLocked = inviteRole !== 'member'}
						<label
							class={`flex items-center gap-1.5 text-xs ${roleLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
						>
							<input
								type="checkbox"
								checked={roleLocked || invitePermissions.includes(p)}
								disabled={roleLocked}
								onchange={(e) => toggleInvitePermission(p, (e.target as HTMLInputElement).checked)}
							/>
							{PERMISSION_LABELS[p]}
						</label>
					{/each}
				</div>
			</div>
			<div class="flex gap-2">
				<Button onclick={createInvite} disabled={creatingInvite || !inviteEmail}>
					{creatingInvite ? 'Creating…' : 'Create invite'}
				</Button>
				<Button variant="outline" onclick={() => (showForm = false)}>Cancel</Button>
			</div>
		</Card.Content>
	</Card.Root>
{/if}

{#if lastInviteLink}
	{@const sent = lastDelivery === 'sent'}
	<div
		class={`flex items-start gap-3 rounded-lg border p-4 ${
			lastDelivery === 'failed'
				? 'border-destructive/30 bg-destructive/5'
				: 'border-success/30 bg-success/5'
		}`}
	>
		<div class="min-w-0 flex-1">
			<p class="text-sm font-medium">
				{#if sent}
					Invite emailed to {lastInviteEmail}
				{:else if lastDelivery === 'failed'}
					Invite created, but the email could not be sent
				{:else}
					Invite ready — copy the link and share it
				{/if}
			</p>
			{#if lastDelivery === 'failed'}
				<p class="text-muted-foreground mt-1 text-xs">
					Check the server logs and your SMTP settings. Send this link manually in the meantime.
				</p>
			{:else if sent}
				<p class="text-muted-foreground mt-1 text-xs">
					Keep this link as a backup in case the mail does not arrive — it is shown only once.
				</p>
			{/if}
			<p class="text-muted-foreground mt-1 truncate font-mono text-xs">{lastInviteLink}</p>
		</div>
		<Button
			size="sm"
			variant="outline"
			onclick={async () => {
				try {
					await navigator.clipboard.writeText(lastInviteLink!);
					toast.success('Invite link copied');
				} catch {
					toast.error('Could not copy to clipboard');
				}
			}}
		>
			<Copy class="mr-1.5 h-3.5 w-3.5" />
			Copy
		</Button>
		<Button size="sm" variant="ghost" onclick={() => (lastInviteLink = null)}>
			<X class="h-4 w-4" />
		</Button>
	</div>
{/if}

{#if pending.length > 0}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-sm font-medium">
				Pending invites
				<span class="text-muted-foreground ml-1 font-normal">({pending.length})</span>
			</Card.Title>
		</Card.Header>
		<Card.Content>
			<div class="divide-y rounded-lg border">
				{#each pending as invite (invite.id)}
					{@const expired = Date.parse(invite.expiresAt) <= Date.now()}
					<div class="flex items-center justify-between gap-4 px-4 py-3">
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">{invite.email}</p>
							<p class="text-muted-foreground text-xs">
								{expired ? 'Expired' : 'Pending'} · {invite.orgRole} · expires {new Date(
									invite.expiresAt
								).toLocaleDateString()}
							</p>
						</div>
						<div class="flex shrink-0 items-center gap-1">
							<!-- Expired invites can be resent too: the link is unrecoverable once minted. -->
							{#if allowsInvites}
								<Button
									size="sm"
									variant="ghost"
									disabled={resendingId === invite.id}
									onclick={() => {
										confirmingResend = invite;
										showResendConfirm = true;
									}}
									title={mailConfigured
										? 'Email a fresh link (the current one stops working)'
										: 'Issue a fresh link (the current one stops working)'}
								>
									<Send class="mr-1.5 h-3.5 w-3.5" />
									{resendingId === invite.id ? 'Sending…' : 'Resend'}
								</Button>
							{/if}
							<Button
								size="sm"
								variant="ghost"
								disabled={revokingId === invite.id}
								onclick={() => {
									confirmingRevoke = invite;
									showRevokeConfirm = true;
								}}
								class="text-destructive hover:text-destructive"
							>
								<Trash2 class="h-4 w-4" />
							</Button>
						</div>
					</div>
				{/each}
			</div>
		</Card.Content>
	</Card.Root>
{/if}

<ConfirmDialog
	bind:open={showResendConfirm}
	title="Resend invite?"
	description={confirmingResend
		? `Resend the invite for "${confirmingResend.email}"? A new link is issued and the previous one stops working.`
		: undefined}
	confirmLabel="Resend"
	pendingLabel="Sending…"
	onConfirm={() => {
		if (confirmingResend) return resendInvite(confirmingResend);
	}}
/>

<ConfirmDialog
	bind:open={showRevokeConfirm}
	title="Revoke invite?"
	description={confirmingRevoke ? `Revoke invite for "${confirmingRevoke.email}"?` : undefined}
	confirmLabel="Revoke"
	pendingLabel="Revoking…"
	variant="destructive"
	onConfirm={() => {
		if (confirmingRevoke) return revokeInvite(confirmingRevoke.id);
	}}
/>
