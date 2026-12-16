'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { authApi } from '@/lib/api/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { ArrowLeft, User as UserIcon, Shield, Key, Trash2 } from 'lucide-react';
import { format } from 'date-fns';

export default function AccountSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const { data: me, isLoading } = useQuery({
    queryKey: ['auth-me'],
    queryFn: authApi.getMe,
  });

  const changePwMutation = useMutation({
    mutationFn: () => authApi.changePassword({ current_password: currentPassword, new_password: newPassword }),
    onSuccess: () => {
      setPwModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwError('');
      toast({ title: 'Password updated', description: 'Your account password has been changed.', type: 'success' });
    },
    onError: (err: any) => setPwError(err.response?.data?.detail || 'Failed to update password.'),
  });

  const deleteAccMutation = useMutation({
    mutationFn: () => authApi.deleteAccount(deletePassword),
    onSuccess: () => {
      localStorage.removeItem('token');
      toast({ title: 'Account deleted', type: 'info' });
      router.replace('/register');
    },
    onError: (err: any) => setDeleteError(err.response?.data?.detail || 'Could not delete account.'),
  });

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (!currentPassword) {
      setPwError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    changePwMutation.mutate();
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <Link href="/settings" className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back to Settings
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Account &amp; Security</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">Manage your authenticated account details and credentials</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-indigo-400" /> Authenticated User
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-muted)]">Email Address</p>
                <p className="font-medium text-[var(--text-primary)] mt-1 break-all">{me?.email || '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-muted)]">Full Name</p>
                <p className="font-medium text-[var(--text-primary)] mt-1">{me?.full_name || '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-muted)]">Account ID</p>
                <p className="font-mono text-xs text-[var(--text-secondary)] mt-1 break-all">{me?.id || '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-muted)]">Member Since</p>
                <p className="font-medium text-[var(--text-primary)] mt-1">
                  {me?.created_at ? format(new Date(me.created_at), 'MMM d, yyyy') : '—'}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-400" /> Password &amp; Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Password</p>
              <p className="text-xs text-[var(--text-secondary)]">Update your account login password (minimum 8 characters).</p>
            </div>
            <Button variant="secondary" onClick={() => setPwModalOpen(true)} icon={<Key className="h-4 w-4" />}>
              Change Password
            </Button>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-red-400">Delete Account</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Permanently remove your user record, profile, uploaded resumes, and application history.
              </p>
            </div>
            <Button variant="danger" onClick={() => setDeleteModalOpen(true)} icon={<Trash2 className="h-4 w-4" />}>
              Delete Account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Change Password Modal */}
      <Modal
        open={pwModalOpen}
        onClose={() => {
          setPwModalOpen(false);
          setPwError('');
        }}
        title="Change Password"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setPwModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={changePwMutation.isPending} onClick={handlePasswordSubmit}>
              Update Password
            </Button>
          </>
        }
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          {pwError && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">{pwError}</p>}
          <Input label="Current Password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          <Input label="New Password (8+ chars)" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <Input label="Confirm New Password" type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} />
        </form>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeleteError('');
        }}
        title="Confirm Account Deletion"
        description="This action cannot be undone."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleteAccMutation.isPending}
              onClick={() => {
                setDeleteError('');
                if (!deletePassword) {
                  setDeleteError('Enter your password to confirm deletion.');
                  return;
                }
                deleteAccMutation.mutate();
              }}
            >
              Permanently Delete
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {deleteError && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">{deleteError}</p>}
          <Input
            label="Verify Password"
            type="password"
            placeholder="Enter your current password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
