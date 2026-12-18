import secrets

from django.db import migrations, models

import chat.models


def fill_codes(apps, schema_editor):
    Room = apps.get_model("chat", "Room")
    for room in Room.objects.all():
        room.invite_code = secrets.token_urlsafe(8)
        room.save(update_fields=["invite_code"])


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("chat", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="room",
            name="invite_code",
            field=models.CharField(max_length=16, null=True),
        ),
        migrations.RunPython(fill_codes, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="room",
            name="invite_code",
            field=models.CharField(default=chat.models.make_invite_code, max_length=16, unique=True),
        ),
    ]