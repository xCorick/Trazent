import { mockApi } from '@/mocks/mockApi';
import { EVIDENCE_FIELDS } from '@/services/fragments';
import { gql, graphql } from '@/services/graphql';
import { mocksEnabled } from '@/services/mode';
import type { Evidence, EvidenceQuery, ReviewEvidenceRequest } from '@/types';

const EVIDENCES = gql`
  query Evidences($filter: EvidenceFilterInput) {
    evidences {
      list(filter: $filter) {
        ...EvidenceFields
      }
    }
  }
  ${EVIDENCE_FIELDS}
`;

const REVIEW_EVIDENCE = gql`
  mutation ReviewEvidence($input: ReviewEvidenceInput!) {
    evidences {
      review(input: $input) {
        ...EvidenceFields
      }
    }
  }
  ${EVIDENCE_FIELDS}
`;

export const evidenceService = {
  list: async (filter?: EvidenceQuery): Promise<Evidence[]> => {
    if (mocksEnabled) return mockApi.evidences.list(filter);
    return (await graphql<{ evidences: { list: Evidence[] } }>(EVIDENCES, { filter })).evidences.list;
  },
  review: async (input: ReviewEvidenceRequest): Promise<Evidence> => {
    if (mocksEnabled) return mockApi.evidences.review(input);
    return (await graphql<{ evidences: { review: Evidence } }>(REVIEW_EVIDENCE, { input })).evidences.review;
  },
};
