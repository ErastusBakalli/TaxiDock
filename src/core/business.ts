export interface DriverAccount {
  id: string;
  verification: 'unverified' | 'pending' | 'verified' | 'rejected';
}

export interface FounderProgram {
  campaigns(): Promise<readonly { id: string; name: string; status: 'draft' | 'open' | 'closed' }[]>;
  submitReferral(code: string): Promise<{ state: 'pending' | 'verified' | 'rejected' }>;
  reserveHardware(campaignId: string): Promise<{ reservationId: string }>;
}

export interface ReleasePolicy {
  resolve(feature: string, driverId?: string): Promise<boolean>;
  setRelease(feature: string, revision: string, rolloutPercent: number): Promise<void>;
  rollback(feature: string, previousRevision: string): Promise<void>;
}

export interface ProductFeedback {
  submit(input: { area: string; message: string }): Promise<void>;
  recordAggregate(event: 'phrase_lookup' | 'qr_created' | 'command_used'): Promise<void>;
}

export interface FounderAdministration {
  reviewVerification(driverId: string, decision: 'verified' | 'rejected'): Promise<void>;
  setCampaignStatus(campaignId: string, status: 'draft' | 'open' | 'closed'): Promise<void>;
}
