import { mockApi } from '@/mocks/mockApi';
import { ATTENDANCE_FIELDS } from '@/services/fragments';
import { gql, graphql } from '@/services/graphql';
import { mocksEnabled } from '@/services/mode';
import type { Attendance } from '@/types';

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

export const attendanceService = {
  today: async (): Promise<Attendance[]> => {
    if (mocksEnabled) return mockApi.attendances.today();
    return (await graphql<{ attendances: { today: Attendance[] } }>(TODAY)).attendances.today;
  },
};
