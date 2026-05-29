"use client";

import { createContext, useContext } from "react";

type UserPrefs = {
  weekStartsOn: 0 | 1;
  showWeightDelta: boolean;
};

const UserPrefsContext = createContext<UserPrefs>({
  weekStartsOn: 1,
  showWeightDelta: true,
});

export function UserPrefsProvider({
  weekStartsOn,
  showWeightDelta,
  children,
}: {
  weekStartsOn: 0 | 1;
  showWeightDelta: boolean;
  children: React.ReactNode;
}) {
  return (
    <UserPrefsContext.Provider value={{ weekStartsOn, showWeightDelta }}>
      {children}
    </UserPrefsContext.Provider>
  );
}

export function useUserPrefs(): UserPrefs {
  return useContext(UserPrefsContext);
}
