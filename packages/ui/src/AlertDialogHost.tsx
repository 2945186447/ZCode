import { useCallback } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useAlertDialogStore } from "@/store/alertDialogStore.js";

export function AlertDialogHost() {
  const { intl } = useZCodeIntl();
  const pendingRequest = useAlertDialogStore((state) => state.pendingRequest);
  const settleAlert = useAlertDialogStore((state) => state.settleAlert);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        settleAlert(false);
      }
    },
    [settleAlert],
  );

  return (
    <AlertDialog open={Boolean(pendingRequest)} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="gap-5">
        <AlertDialogHeader className="gap-2">
          <AlertDialogTitle>{pendingRequest?.title}</AlertDialogTitle>
          {pendingRequest?.description ? (
            <AlertDialogDescription>{pendingRequest.description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:justify-end">
          <AlertDialogAction
            onClick={() => settleAlert(true)}
            size="lg"
            className="h-9 px-4"
          >
            {pendingRequest?.actionLabel ?? intl.formatMessage({ id: "common.confirm" })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
