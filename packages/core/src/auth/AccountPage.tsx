import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Avatar,
  Button,
  Field,
  Input,
  Loading,
  Panel,
  SectionHeader,
  Switch,
  playHaptic,
  playSound,
  useFeedbackPrefs,
  useToast,
} from '@atp/ui';
import { auth } from '../api/auth';
import { squarePhoto } from '../lib/image';
import { useAuthedSession, useSession } from '../session';
import { useMyProfileMutations, useTeamMember } from '../team/queries';
import type { TeamProfile } from '../types';

const MIN_PASSWORD = 8;

const FormError = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="text-[13px] font-semibold text-danger-fg">
    {children}
  </div>
);

/**
 * `/account` in every app: own name (PATCH /v1/me), password (Supabase Auth), sign out.
 * `children` adds app settings, e.g. notifications in ATP Patients.
 */
export function AccountPage({
  children,
  onSignOut,
}: {
  children?: ReactNode;
  /** Runs before signing out, e.g. to drop this device's notifications. */
  onSignOut?: () => Promise<void>;
}) {
  const session = useAuthedSession();
  const { signOut } = useSession();
  const navigate = useNavigate();
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <div className="flex items-center gap-3 border-2 border-ink bg-white px-4 py-3">
        <Avatar initials={session.user.initials} src={session.user.photoUrl} filled size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{session.user.fullName}</div>
          <div className="text-sm text-neutral-700">
            {session.roleLabel} · {session.clinicName}
          </div>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            await onSignOut?.().catch(() => undefined);
            await signOut();
            navigate('/login');
          }}
        >
          Sign out
        </Button>
      </div>
      <ProfileSection />
      <NameForm />
      <PasswordForm />
      <ThisPhone />
      {children}
    </div>
  );
}

const list = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Photo and the about section colleagues read on your profile (L22, D-060). */
function ProfileSection() {
  const session = useAuthedSession();
  const { data } = useTeamMember(session.memberId);
  return (
    <section aria-label="Your profile" className="flex flex-col gap-3">
      <SectionHeader
        title="Your profile"
        aside={
          <Link to={`/team/${session.memberId}`} className="font-semibold">
            See it as colleagues do →
          </Link>
        }
      />
      {data ? (
        <ProfileForm key={data.memberId} profile={data} />
      ) : (
        <Loading label="Loading your profile" />
      )}
    </section>
  );
}

function ProfileForm({ profile }: { profile: TeamProfile }) {
  const toast = useToast();
  const { update, upload, remove } = useMyProfileMutations();
  const file = useRef<HTMLInputElement>(null);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [quals, setQuals] = useState(profile.qualifications.join(', '));
  const [specs, setSpecs] = useState(profile.specialisations.join(', '));
  const [langs, setLangs] = useState(profile.languages.join(', '));
  const [error, setError] = useState('');

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    try {
      await upload.mutateAsync(await squarePhoto(f));
      toast('Photo updated');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload the photo.');
    } finally {
      if (file.current) file.current.value = '';
    }
  };
  const save = async () => {
    setError('');
    const fields = {
      qualifications: list(quals),
      specialisations: list(specs),
      languages: list(langs),
    };
    if (
      fields.qualifications.length > 10 ||
      fields.specialisations.length > 12 ||
      fields.languages.length > 8
    )
      return setError('Up to 10 qualifications, 12 specialisations and 8 languages.');
    if (
      [...fields.qualifications, ...fields.specialisations, ...fields.languages].some(
        (x) => x.length > 80,
      )
    )
      return setError('Keep each item under 80 characters.');
    try {
      await update.mutateAsync({ bio: bio.trim() || null, ...fields });
      toast('Profile saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    }
  };

  return (
    <Panel className="gap-4 p-4">
      <div className="flex items-center gap-4">
        <Avatar initials={profile.initials} src={profile.photoUrl} size={96} alt="Your photo" />
        <div className="flex flex-col items-start gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={upload.isPending}
            onClick={() => file.current?.click()}
          >
            {upload.isPending ? 'Uploading…' : profile.photoUrl ? 'Change photo' : 'Add photo'}
          </Button>
          {profile.photoUrl && (
            <Button
              variant="link"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutateAsync().then(
                  () => toast('Photo removed'),
                  () => setError('Could not remove the photo.'),
                )
              }
            >
              Remove photo
            </Button>
          )}
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            aria-label="Profile photo"
            className="hidden"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <span className="text-xs text-neutral-700">Cropped square. Colleagues see it.</span>
        </div>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="About you" hint={`${bio.length}/600 · what you treat and how you work`}>
          {(id) => (
            <textarea
              id={id}
              value={bio}
              maxLength={600}
              rows={3}
              onChange={(e) => setBio(e.target.value)}
              className="min-h-24 w-full rounded-none border-2 border-ink bg-white px-3 py-2 text-base text-ink"
            />
          )}
        </Field>
        <Field label="Qualifications" hint="Separate with commas, e.g. BPT, MPT (Ortho)">
          {(id) => <Input id={id} value={quals} onChange={(e) => setQuals(e.target.value)} />}
        </Field>
        <Field label="Specialisations" hint="e.g. Sports injuries, Post-op knee">
          {(id) => <Input id={id} value={specs} onChange={(e) => setSpecs(e.target.value)} />}
        </Field>
        <Field label="Languages" hint="e.g. Marathi, Hindi, English">
          {(id) => <Input id={id} value={langs} onChange={(e) => setLangs(e.target.value)} />}
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" className="self-start" disabled={update.isPending}>
          Save profile
        </Button>
      </form>
    </Panel>
  );
}

/** Sounds, haptics and celebrations, per person on this phone (D-059). */
function ThisPhone() {
  const { prefs, setPrefs } = useFeedbackPrefs();
  return (
    <section aria-label="On this phone" className="flex flex-col gap-3">
      <SectionHeader title="On this phone" />
      <Panel className="px-4 py-1">
        <Switch
          label="Sounds"
          hint="Short, quiet sounds when you save, mark a visit or finish a plan."
          checked={prefs.sounds}
          onChange={(sounds) => {
            setPrefs({ sounds });
            if (sounds) playSound('save');
          }}
        />
        <Switch
          label="Haptics"
          hint="A light tap on the phone when an action goes through."
          checked={prefs.haptics}
          onChange={(haptics) => {
            setPrefs({ haptics });
            if (haptics) playHaptic('tap');
          }}
        />
        <Switch
          label="Celebrations"
          hint="Confetti when a treatment plan is complete or you earn a badge."
          checked={prefs.celebrations}
          onChange={(celebrations) => setPrefs({ celebrations })}
        />
      </Panel>
    </section>
  );
}

function NameForm() {
  const session = useAuthedSession();
  const { updateName } = useSession();
  const toast = useToast();
  const [name, setName] = useState(session.user.fullName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return setError('Enter your name.');
    setBusy(true);
    setError('');
    try {
      await updateName(name.trim());
      toast('Name saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Your name" className="flex flex-col gap-3">
      <SectionHeader title="Your name" />
      <Panel className="p-4">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label="Name" hint="Shown on entries, appointments and the team list.">
            {(id) => (
              <Input
                id={id}
                value={name}
                autoComplete="name"
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
              />
            )}
          </Field>
          {error && <FormError>{error}</FormError>}
          <Button
            type="submit"
            className="self-start"
            disabled={busy || name.trim() === session.user.fullName}
          >
            Save name
          </Button>
        </form>
      </Panel>
    </section>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!current) return setError('Enter your current password.');
    if (next.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (next !== confirm) return setError('The new passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await auth.changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast('Password changed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const field = (
    label: string,
    value: string,
    set: (v: string) => void,
    autoComplete: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      {(id) => (
        <Input
          id={id}
          type="password"
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => {
            set(e.target.value);
            setError('');
          }}
        />
      )}
    </Field>
  );
  return (
    <section aria-label="Password" className="flex flex-col gap-3">
      <SectionHeader title="Password" />
      <Panel className="p-4">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {field('Current password', current, setCurrent, 'current-password')}
          {field(
            'New password',
            next,
            setNext,
            'new-password',
            `At least ${MIN_PASSWORD} characters.`,
          )}
          {field('Repeat new password', confirm, setConfirm, 'new-password')}
          {error && <FormError>{error}</FormError>}
          <Button type="submit" variant="primary" className="self-start" disabled={busy}>
            Change password
          </Button>
        </form>
      </Panel>
    </section>
  );
}
