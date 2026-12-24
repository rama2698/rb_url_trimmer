from datetime import timedelta
import random
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from backend.models import DailyClickStat, TrimmedUrl


SAMPLE_DESTINATIONS = [
    "https://www.figma.com/community/file/13892019283/obsidian-kit",
    "https://vimeo.com/918273645/maya-chen-motion-reel-2026",
    "https://maya.notion.site/Designing-Interfaces-That-Age-Well",
    "https://www.notion.so/maya/workspace-gear-list-2026",
    "https://tally.so/r/maya-beta-intake-form-v1",
    "https://docs.djangoproject.com/en/stable/topics/db/aggregation/",
    "https://tailwindcss.com/docs/responsive-design",
    "https://github.com/python/cpython",
    "https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams",
    "https://news.ycombinator.com/",
]


class Command(BaseCommand):
    help = "Creates dummy ShortenedURL records and 30 days of DailyClickStat data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--username",
            type=str,
            default=None,
            help="Assign links to this username (creates user if missing).",
        )
        parser.add_argument(
            "--links",
            type=int,
            default=10,
            help="Number of dummy links to create (default: 10).",
        )
        parser.add_argument(
            "--days",
            type=int,
            default=30,
            help="Number of past days to generate stats for (default: 30).",
        )
        parser.add_argument(
            "--seed",
            type=int,
            default=42,
            help="Random seed for reproducible dummy numbers.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        rng = random.Random(options["seed"])
        num_links = max(1, options["links"])
        num_days = max(1, options["days"])
        username = options["username"]

        user = None
        if username:
            User = get_user_model()
            user, created = User.objects.get_or_create(
                username=username,
                defaults={"email": f"{username}@example.com"},
            )
            if created:
                user.set_unusable_password()
                user.save(update_fields=["password"])

        today = timezone.localdate()
        dates = [today - timedelta(days=offset) for offset in range(num_days)]

        created_count = 0
        for idx in range(num_links):
            dest_url = SAMPLE_DESTINATIONS[idx % len(SAMPLE_DESTINATIONS)]
            is_active = idx % 5 != 4  # ~80% active, ~20% inactive/archived

            # ShortenedURL.save() auto-generates `short_code` from `id ^ SECRET`
            link = TrimmedUrl.objects.create(
                user=user,
                original_url=f"{dest_url}?ref=dummy_{idx + 1}",
                is_active=is_active,
            )

            total_clicks = 0
            stat_objs = []

            for day in dates:
                # Occasional zero-click days for realistic sparklines/charts
                if rng.random() < 0.2:
                    continue

                # Higher recent activity on earlier links so top-10 ordering varies
                base_max = max(15, 250 - idx * 20)
                day_clicks = rng.randint(1, base_max)
                total_clicks += day_clicks

                stat_objs.append(
                    DailyClickStat(
                        short_url=link,
                        date=day,
                        clicks=day_clicks,
                    )
                )

            if stat_objs:
                DailyClickStat.objects.bulk_create(
                    stat_objs,
                    update_conflicts=True,
                    update_fields=["clicks"],
                    unique_fields=["short_url", "date"],
                )

            link.clicks = total_clicks
            link.save(update_fields=["clicks", "updated_at"])
            created_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Created {created_count} dummy links with up to {num_days} days of DailyClickStat rows."
            )
        )