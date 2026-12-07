import { useQuery } from "@tanstack/react-query";

import { getMe } from "@/lib/api";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: 0,
    staleTime: 60_000,
  });
}