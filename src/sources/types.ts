export interface CollectedJob {
  externalId: string;
  source: string;
  title: string;
  company: string | null;
  location: string | null;
  url: string;
  description: string;
  publishedAt: Date;
}

export interface JobSource {
  name: string;
  fetchJobs(since: Date): Promise<CollectedJob[]>;
}
