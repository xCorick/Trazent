import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/services/queryKeys';
import { attendanceService } from './api';

export const useTodayAttendances = () =>
  useQuery({ queryKey: queryKeys.attendancesToday, queryFn: attendanceService.today });
