import { useState } from 'react';
import { Check, Copy, ImagePlus, UserPlus, X } from 'lucide-react';
import type { PlayerAvatar, PlayerProfile, PublicProfile } from '../shared/types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface ProfileFriendsModalProps {
  open: boolean;
  onClose: () => void;
  profile: PlayerProfile;
  friendProfiles: PublicProfile[];
  onUpdateProfile: (displayName: string, avatar: PlayerAvatar) => void;
  onSendFriendRequest: (targetUid: string) => void;
  onRespondFriendRequest: (fromUid: string, accept: boolean) => void;
  onRemoveFriend: (targetUid: string) => void;
}

const PRESET_EMOJIS = ['🃏', '🎩', '🦊', '🦁', '🦉', '🐉', '🦚', '⚡', '👑', '💎'];
const INITIAL_COLORS = ['GOLD', 'BROWN', 'PINK', 'ORANGE', 'BLACK', 'EMERALD'];

export function ProfileFriendsModal({
  open,
  onClose,
  profile,
  friendProfiles,
  onUpdateProfile,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
}: ProfileFriendsModalProps) {
  const [tab, setTab] = useState<'PROFILE' | 'FRIENDS'>('PROFILE');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [avatar, setAvatar] = useState<PlayerAvatar>(profile.avatar);
  const [friendUidInput, setFriendUidInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  if (!open) return null;

  const handleCopyUid = () => {
    void navigator.clipboard?.writeText(profile.uid);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a PNG, JPEG, or WebP image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 144;
        canvas.height = 144;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 144, 144);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        if (dataUrl.length > 350000) {
          setUploadError('Image is too large even after compression.');
          return;
        }
        setAvatar({ kind: 'IMAGE', value: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(displayName, avatar);
  };

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{8}$/.test(friendUidInput.trim())) return;
    onSendFriendRequest(friendUidInput.trim());
    setFriendUidInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-[#D4AF37]/25 bg-[#0F1E19] text-[#F4EFE6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-xl font-bold">Player Profile & Friends</h2>
            <span className="text-xs text-[#A8B5AF] font-mono-tabular">UID {profile.uid}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-[#A8B5AF] hover:bg-white/5 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-white/10 px-6 py-3">
          <button
            type="button"
            onClick={() => setTab('PROFILE')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'PROFILE'
                ? 'bg-[#D4AF37] text-[#141008]'
                : 'text-[#A8B5AF] hover:bg-white/5 hover:text-white'
            }`}
          >
            Profile & Avatar
          </button>
          <button
            type="button"
            onClick={() => setTab('FRIENDS')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'FRIENDS'
                ? 'bg-[#D4AF37] text-[#141008]'
                : 'text-[#A8B5AF] hover:bg-white/5 hover:text-white'
            }`}
          >
            Friends ({friendProfiles.length})
            {profile.incomingRequests.length > 0 && ` · ${profile.incomingRequests.length} Pending`}
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {tab === 'PROFILE' ? (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0A1411] px-4 py-3">
                <div className="flex items-center gap-3">
                  <AvatarBadge avatar={avatar} displayName={displayName || profile.displayName} size="lg" />
                  <div>
                    <p className="text-xs text-[#A8B5AF]">Your Unique 8-Digit UID</p>
                    <p className="font-mono-tabular text-lg font-semibold text-[#F7E08B] tracking-wider">
                      {profile.uid}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium text-[#F7E08B] hover:bg-[#D4AF37]/10 transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy UID'}
                </button>
              </div>

              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-[#D6DDD9] mb-1.5">
                  Display Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={20}
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0A1411] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  placeholder="Enter display name"
                />
              </div>

              <div className="space-y-3">
                <span className="block text-sm font-medium text-[#D6DDD9]">Preset Emoji Avatar</span>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {PRESET_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setAvatar({ kind: 'EMOJI', value: emoji })}
                      className={`h-10 rounded-lg border text-lg flex items-center justify-center transition-colors ${
                        avatar.kind === 'EMOJI' && avatar.value === emoji
                          ? 'border-[#D4AF37] bg-[#D4AF37]/20'
                          : 'border-white/10 bg-[#0A1411] hover:border-white/30'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <span className="block text-sm font-medium text-[#D6DDD9]">Monogram Initials Badge</span>
                <div className="flex flex-wrap gap-2">
                  {INITIAL_COLORS.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => setAvatar({ kind: 'INITIALS', value: token })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                        avatar.kind === 'INITIALS' && avatar.value === token
                          ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F7E08B]'
                          : 'border-white/10 bg-[#0A1411] text-[#D6DDD9] hover:border-white/30'
                      }`}
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-[#D6DDD9]">Upload Custom Photo</span>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#0A1411] px-4 py-2 text-xs font-medium text-[#D6DDD9] hover:border-[#D4AF37]/50 transition-colors">
                  <ImagePlus className="w-4 h-4 text-[#D4AF37]" />
                  Choose Image File
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-[#D6DDD9] hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#D4AF37] px-5 py-2 text-sm font-semibold text-[#141008] hover:bg-[#E4C252] transition-colors"
                >
                  Save Profile
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <form onSubmit={handleAddFriend} className="space-y-2">
                <label htmlFor="friend-uid" className="block text-sm font-medium text-[#D6DDD9]">
                  Add Friend by 8-Digit UID
                </label>
                <div className="flex gap-2">
                  <input
                    id="friend-uid"
                    type="text"
                    maxLength={8}
                    pattern="\d{8}"
                    value={friendUidInput}
                    onChange={(e) => setFriendUidInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="e.g. 48291034"
                    className="flex-1 rounded-lg border border-white/15 bg-[#0A1411] px-3.5 py-2.5 font-mono-tabular text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={friendUidInput.length !== 8}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#141008] disabled:opacity-40 hover:bg-[#E4C252] transition-colors whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-4 h-4" />
                    Send Request
                  </button>
                </div>
              </form>

              {profile.incomingRequests.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A8B5AF]">
                    Incoming Friend Requests
                  </h3>
                  <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A1411]">
                    {profile.incomingRequests.map((req) => (
                      <div key={req.fromUid} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3">
                          <AvatarBadge avatar={req.fromAvatar} displayName={req.fromName} size="sm" />
                          <div>
                            <p className="text-sm font-medium text-white">{req.fromName}</p>
                            <p className="font-mono-tabular text-xs text-[#A8B5AF]">UID {req.fromUid}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onRespondFriendRequest(req.fromUid, true)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondFriendRequest(req.fromUid, false)}
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#D6DDD9] hover:bg-white/5"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A8B5AF]">
                  Friends List ({friendProfiles.length})
                </h3>
                {friendProfiles.length === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-[#0A1411] p-6 text-center text-sm text-[#A8B5AF]">
                    No friends added yet. Share your 8-digit UID ({profile.uid}) with teammates or opponents!
                  </div>
                ) : (
                  <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A1411]">
                    {friendProfiles.map((f) => (
                      <div key={f.uid} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3">
                          <AvatarBadge avatar={f.avatar} displayName={f.displayName} size="sm" />
                          <div>
                            <p className="text-sm font-medium text-white">{f.displayName}</p>
                            <p className="font-mono-tabular text-xs text-[#A8B5AF]">
                              UID {f.uid} · {f.online ? 'Online' : 'Offline'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveFriend(f.uid)}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#A8B5AF] hover:border-rose-500/40 hover:text-rose-300 transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
