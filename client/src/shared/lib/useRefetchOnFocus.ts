import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';

// Tab screens stay mounted, so coming back to one does not refetch by itself.
export function useRefetchOnFocus() {
  const queryClient = useQueryClient();

  useFocusEffect(
    useCallback(() => {
      queryClient.refetchQueries({ type: 'active', stale: true }, { cancelRefetch: false });
    }, [queryClient]),
  );
}
