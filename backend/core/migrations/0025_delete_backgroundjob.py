from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0024_retire_close_possession"),
    ]

    operations = [
        migrations.DeleteModel(
            name="BackgroundJob",
        ),
    ]
