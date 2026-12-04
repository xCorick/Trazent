import { mockApi } from '@/mocks/mockApi';
import { ATTENDANCE_FIELDS } from '@/services/fragments';
import { gql, graphql } from '@/services/graphql';
import { mocksEnabled } from '@/services/mode';
import type { Attendance, ReviewAttendanceRequest } from '@/types';

const TODAY = gql`
  query TodayAttendances {
    attendances {
      today {
        ...AttendanceFields
      }
    }
  }
  ${ATTENDANCE_FIELDS}
`;

const REVIEW_ATTENDANCE = gql`
  mutation ReviewAttendance($input: ReviewAttendanceInput!) {
    attendances {
      review(input: $input) {
        ...AttendanceFields
      }
    }
  }
  ${ATTENDANCE_FIELDS}
`;

export const attendanceService = {
  today: async (): Promise<Attendance[]> => {
    if (mocksEnabled) return mockApi.attendances.today();
    return (await graphql<{ attendances: { today: Attendance[] } }>(TODAY)).attendances.today;
  },
  review: async (input: ReviewAttendanceRequest): Promise<Attendance> => {
    if (mocksEnabled) return mockApi.attendances.review(input);
    return (await graphql<{ attendances: { review: Attendance } }>(REVIEW_ATTENDANCE, { input })).attendances.review;
  },
};
