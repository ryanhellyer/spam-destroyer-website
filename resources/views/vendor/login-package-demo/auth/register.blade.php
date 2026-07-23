@extends('layouts.app')

@section('robots', 'noindex')
@section('body-class', 'register')
@section('page-title', 'Register Admin')
@section('page-tagline', 'Create an admin account')

@section('header-form')
@endsection

@section('content')
    <section class="primary">
        <div class="wrapper" style="max-width:500px">
            <form method="POST" action="{{ route('register') }}" class="wide">
                @csrf
                <p>
                    <label for="name">Name</label>
                    <input id="name" type="text" name="name" value="{{ old('name') }}" required autofocus>
                    @error('name')
                        <span class="inline-error">{{ $message }}</span>
                    @enderror
                </p>
                <p>
                    <label for="email">Email</label>
                    <input id="email" type="email" name="email" value="{{ old('email') }}" required>
                    @error('email')
                        <span class="inline-error">{{ $message }}</span>
                    @enderror
                </p>
                <p>
                    <label for="password">Password</label>
                    <input id="password" type="password" name="password" required>
                    @error('password')
                        <span class="inline-error">{{ $message }}</span>
                    @enderror
                </p>
                <p>
                    <label for="password_confirmation">Confirm Password</label>
                    <input id="password_confirmation" type="password" name="password_confirmation" required>
                </p>
                <p>
                    <input class="button" type="submit" value="Register">
                </p>
            </form>
        </div>
    </section>
@endsection
