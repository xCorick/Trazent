import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/services/queryKeys';
import type { ReviewAttendanceRequest } from '@/types';
import { attendanceService } from './api';

export const useTodayAttendances = () =>
  useQuery({ queryKey: queryKeys.attendancesToday, queryFn: attendanceService.today });

/** Aceptar o rechazar una asistencia. Refresca las asistencias (hoy y reportes) y los indicadores del inicio. */
export function useReviewAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ReviewAttendanceRequest) => attendanceService.review(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['attendances'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}
