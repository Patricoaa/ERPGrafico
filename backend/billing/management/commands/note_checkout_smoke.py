from django.core.management.base import BaseCommand

from billing.note_checkout_smoke import run_note_checkout_smoke


class Command(BaseCommand):
    help = "Test NoteCheckoutService functionality"

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS("Running Note Checkout Service tests...\n"))

        success = run_note_checkout_smoke()

        if success:
            self.stdout.write(self.style.SUCCESS("\nTests completed successfully!"))
        else:
            self.stdout.write(self.style.ERROR("\nTests failed!"))
