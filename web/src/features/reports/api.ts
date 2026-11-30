import { mockApi } from '@/mocks/mockApi';
import { ApiError } from '@/services/apiError';
import { ATTENDANCE_FIELDS } from '@/services/fragments';
import { gql, graphql } from '@/services/graphql';
import { mocksEnabled } from '@/services/mode';
import type { Attendance, AttendanceReportQuery } from '@/types';

const ATTENDANCE_REPORT = gql`
  query AttendanceReport($filter: AttendanceReportInput!) {
    reports {
      attendance(filter: $filter) {
        ...AttendanceFields
      }
    }
  }
  ${ATTENDANCE_FIELDS}
`;

export const REPORT_NOT_AVAILABLE = 'El reporte de asistencias todavía no está disponible en la API.';

export const reportService = {
  attendance: async (filter: AttendanceReportQuery): Promise<Attendance[]> => {
    if (mocksEnabled) return mockApi.reports.attendance(filter);
    try {
      return (await graphql<{ reports: { attendance: Attendance[] } }>(ATTENDANCE_REPORT, { filter })).reports
        .attendance;
    } catch (error) {
      // Mientras la API no tenga `reports.attendance`, el esquema rechaza la consulta como documento inválido.
      if (
        error instanceof ApiError &&
        (error.code === 'INVALID_DOCUMENT' || error.code === 'GRAPHQL_VALIDATION_FAILED')
      ) {
        throw new ApiError(REPORT_NOT_AVAILABLE, 501, 'REPORT_NOT_AVAILABLE');
      }
      throw error;
    }
  },
};
