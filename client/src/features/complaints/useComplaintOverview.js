import { useCachedQuery } from '@/hooks/useCachedQuery';
import { complaintOverviewQuery } from '@/lib/queries';

// The counts and short lists of the Complaint Box. Several parts of a page
// read them, and one request answers them all.
export const useComplaintOverview = (options) => useCachedQuery(complaintOverviewQuery(), { freshFor: 30000, ...options });
