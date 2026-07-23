<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\UrlMapping;
use App\Services\AnalyticsService;
use Illuminate\View\View;

class AdminController extends Controller
{
    public function __construct(
        private AnalyticsService $analyticsService
    ) {}

    public function index(): View
    {
        $mappings = UrlMapping::orderBy('created_at', 'desc')->get();

        $mappings = $mappings->map(function ($mapping) {
            $redisHits = $this->analyticsService->getHitCount('/check/'.$mapping->slug);
            $mapping->total_hits = ($mapping->hit_count ?? 0) + $redisHits;

            return $mapping;
        });

        return view('admin-index', [
            'mappings' => $mappings,
        ]);
    }
}
