@extends('layouts.app')

@section('body-class', 'home')
@section('page-title')
Spam <span>Destroyer</span>
@endsection

@section('header-stats')
	<div><div class="stat-num">10K+</div><div class="stat-lbl">Bots Defeated</div></div>
	<div><div class="stat-num">100%</div><div class="stat-lbl">Spam Block Rate</div></div>
	<div><div class="stat-num">5★</div><div class="stat-lbl">User Rating</div></div>
@endsection

@section('content')
	<section class="testimonials">
		<div class="wrapper">
			<div class="intro">
				<span class="section-label">Testimonials</span>
				<h1>Loved by communities worldwide</h1>
				<p>Real people, real results — spam gone in seconds.</p>
			</div>

			<div class="grid">
				<blockquote>
					<div class="quote-top">
						<img src="/images/craig-sailor.avif" width="300" height="300" alt="Craig Sailor" />
					</div>
					<div class="quote-bot">
						<p>Stunning service! Spam made our large Telegram group unusable. Switching to Spam Destroyer instantly brought us zero spam. Members are thrilled!</p>
						<cite>Craig Sailor – Berlin Coworking Club</cite>
					</div>
				</blockquote>

				<blockquote>
					<div class="quote-top">
						<img src="/images/georg-preller.avif" width="300" height="300" alt="Georg Preller" />
					</div>
					<div class="quote-bot">
						<p>Spam has threatened the telegram groups of Abenteuer Freundschaft. Spam Destroyer stopped spam bots immediately down to zero. Also, our WordPress comment section is spam-free now. Thank you for the relief!</p>
						<cite>Georg Preller – <a href="https://www.abenteuer-freundschaft.de">Abenteuer Freundschaft</a></cite>
					</div>
				</blockquote>

				<blockquote>
					<div class="quote-top">
						<img src="/images/liubov-kurilova.avif" width="300" height="300" alt="Liubov Kurilova" />
					</div>
					<div class="quote-bot">
						<p>Spammers constantly interrupted my DMs and comments, making it tough to connect with followers. Thanks to Spam Destroyer, my Kurilove_Art channel now has instant, zero-spam protection. I can finally focus on creating!</p>
						<cite>Liubov Kurilova – Kurilove_Art</cite>
					</div>
				</blockquote>
			</div>
		</div>
	</section>

	<section class="cta">
		<div class="wrapper">
			<span class="section-label">WordPress Plugin</span>
			<h1>WordPress Spam Destroyer</h1>
			<p>Stops automated spam while remaining as unobtrusive as possible to regular commenters. Simply install, and enjoy a spam free website. Perfect if you're sick of spam. Works via JavaScript with cookies and hidden fields to block bots without bothering real users.</p>
			<a href="https://wordpress.org/plugins/spam-destroyer/" class="button">Download WordPress plugin</a>
		</div>
	</section>
@endsection
