import "server-only";

import { listAssessments, listStakeholderResponses, findShare } from "./store";
import type { Assessment, Share, StakeholderResponse } from "./store-types";

/**
 * The third hat. Someone signed in with an email address can also have been
 * invited to rate other organisations as a stakeholder. Those invitations are
 * matched on the email the inviter typed, so a person who is a client, a team
 * member and a stakeholder sees all three from one sign-in.
 *
 * Only email can match: an invitation records an email address and no number.
 */

export type Invitation = {
  token: string;
  assessmentId: string;
  organisation: string;
  invitedBy: string;
  relationship: string;
  invitedAt: string;
  respondedAt: string | null;
};

const toInvitation = (a: Assessment, s: Share): Invitation => ({
  token: s.token,
  assessmentId: a.id,
  organisation: a.profile.organisation,
  invitedBy: a.profile.contactName,
  relationship: s.relationship,
  invitedAt: s.invitedAt,
  respondedAt: s.respondedAt,
});

const emailOf = (key: string): string | null => (key.startsWith("e:") ? key.slice(2) : null);

/** Every invitation addressed to this contact, waiting ones first. Sample data never counts. */
export async function invitationsFor(key: string): Promise<Invitation[]> {
  const email = emailOf(key);
  if (!email) return [];
  const all = await listAssessments();
  const out: Invitation[] = [];
  for (const a of all) {
    if (a.sample) continue;
    for (const s of a.shares) {
      if (s.email.trim().toLowerCase() === email) out.push(toInvitation(a, s));
    }
  }
  return out.sort((x, y) => {
    if (Boolean(x.respondedAt) !== Boolean(y.respondedAt)) return x.respondedAt ? 1 : -1;
    return y.invitedAt.localeCompare(x.invitedAt);
  });
}

/** One invitation and the answers given to it, only if it was addressed to this contact. */
export async function invitationFor(
  key: string,
  token: string,
): Promise<{ invitation: Invitation; response: StakeholderResponse | null } | null> {
  const email = emailOf(key);
  if (!email) return null;
  const found = await findShare(token).catch(() => undefined);
  if (!found || found.assessment.sample) return null;
  if (found.share.email.trim().toLowerCase() !== email) return null;

  const responses = await listStakeholderResponses(found.assessment.id);
  const response = responses.find((r) => r.shareToken === token) ?? null;
  return { invitation: toInvitation(found.assessment, found.share), response };
}
